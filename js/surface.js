// surface.js — walking around on a planet: harvest resources, meet aliens, survive hazards.
(function () {
  'use strict';
  const { RESOURCES, HAZARDS, ITEMS } = window.Planets;
  const { mulberry32, hash2 } = window.World;
  const P = window.Profile;

  const SIZE = 2600; // surface is SIZE x SIZE world units
  const GROUND = [
    ['#4e3430', '#5f3f39', '#2f1d1a'], // ringed giant
    ['#7a4c1e', '#925c26', '#4a2a0e'], // hot gas giant
    ['#2f7480', '#3a8794', '#1d4c55'], // ocean
    ['#3d2448', '#4d2e5a', '#24132c'], // toxic
    ['#5f6368', '#6f7378', '#3c3f43'], // barren
    ['#3a6e35', '#467f40', '#28502a'], // terran
    ['#2a1410', '#3a1a12', '#1a0a08'], // lava
    ['#c4dcea', '#dcedf7', '#9ec0d6'], // ice
    ['#1f5a24', '#2a6e2c', '#123a16'], // jungle
    ['#3a4a7a', '#4a5e94', '#26305a'], // crystal
    ['#3a3e5a', '#464b6c', '#262a40'], // storm
    ['#3a4220', '#4a5428', '#242a12'], // radioactive
    ['#3a1e4a', '#4a2a5c', '#26122e'], // fungal
    ['#6a5a44', '#7a6a50', '#4a3e2e'], // ruin
    ['#5a1a2a', '#6e2236', '#3a0e1a'], // living
    ['#4a4466', '#5a547a', '#2e2a44'], // shattered
    ['#4a525c', '#566070', '#30363e'], // derelict station
  ];
  const HAZE = { toxic: 'rgba(120,255,80,0.07)', heat: 'rgba(255,120,30,0.08)', cold: 'rgba(120,190,255,0.08)', vacuum: 'rgba(0,0,0,0.12)', gravity: 'rgba(80,40,120,0.06)', radiation: 'rgba(160,255,60,0.08)', magma: 'rgba(255,80,20,0.08)', deepcold: 'rgba(160,210,255,0.1)', static: 'rgba(120,140,255,0.05)', spores: 'rgba(200,100,240,0.06)', acid: 'rgba(200,255,80,0.07)', resonance: 'rgba(150,240,255,0.05)', void: 'rgba(40,10,80,0.12)' };
  const FRIENDLY_LINES = [
    'Greetings, sky-walker! Take this, for luck.',
    'You smell of engine grease. We like that. A gift!',
    'Our elders say the pirates grow bold. Be careful out there.',
    'Rare stones sell best far from where they are dug.',
    'Another traveler! Here — we have plenty of this.',
  ];

  const WORLD_TIPS = {
    6: 'Lava pools burn through any suit. Watch your step.', 7: 'The ice is slick. You will slide when you change direction.',
    8: 'Dense jungle. Lots of plants, and lots of things that eat travelers.', 9: 'Crystal everywhere. Shard wisps guard the best veins.',
    10: 'Lightning storms! Get out of the glowing rings before they strike.', 11: 'Radiation is lethal without a Rad Suit.',
    12: 'Thick spore clouds. The mushroom folk here are usually friendly.', 13: 'An ancient city. Its sentinels still guard the dig site.',
    14: 'This planet is alive. Kill its hunters and more will grow back.', 15: 'The world is broken apart. Do not walk into the chasms.',
    16: 'A dead station. Salvage is everywhere, and so are squatters.',
  };
  let S = null;          // current surface state
  let ctxRef = null;     // { keys, canvas, onReturn }
  const mouse = { x: 0, y: 0, down: false };
  let inited = false;

  function initMouse(canvas) {
    if (inited) return; inited = true;
    canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
    canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouse.down = true; });
    window.addEventListener('mouseup', () => (mouse.down = false));
  }

  // ---------------- setup ----------------
  function start(planet, det, ctx) {
    if (window.AlienLook) AlienLook.preload();
    ctxRef = ctx; initMouse(ctx.canvas);
    const r = mulberry32(det.surfaceSeed);
    const cx = SIZE / 2, cy = SIZE / 2;
    const away = (min) => { // random point at least `min` from the ship
      for (;;) { const x = 80 + r() * (SIZE - 160), y = 80 + r() * (SIZE - 160); if (Math.hypot(x - cx, y - cy) > min) return { x, y }; }
    };
    const nodes = [];
    const pool = det.resources.filter((k) => k !== 'relic');
    for (let i = 0; i < 34; i++) {
      const p = away(220);
      nodes.push({ ...p, res: pool[(r() * pool.length) | 0], amount: 3 + ((r() * 4) | 0), seed: r() * 1000, i });
    }
    if (det.resources.includes('relic')) for (let i = 0; i < 2; i++) nodes.push({ ...away(700), res: 'relic', amount: 1, seed: r() * 1000, i: 34 + i });
    // what you've already mined here stays mined (deposits grow back after a while; relics never do)
    const mined = minedRecord(planet.id, false);
    if (mined) for (let j = nodes.length - 1; j >= 0; j--) {
      const nd = nodes[j], took = (mined.n[nd.i] || 0) + (mined.perm[nd.i] || 0);
      if (took) { nd.amount -= took; if (nd.amount <= 0) nodes.splice(j, 1); }
    }

    const decor = [];
    for (let i = 0; i < 320; i++) {
      const p = { x: r() * SIZE, y: r() * SIZE, s: 6 + r() * 26, kind: r() < 0.65 ? 'rock' : 'tuft', pts: [] };
      const n = 6 + ((r() * 4) | 0);
      for (let k = 0; k < n; k++) p.pts.push(0.7 + r() * 0.4);
      decor.push(p);
    }

    const aliens = [];
    const inv = ctx.invasion;
    // invasion battle: a native village under attack (normal wildlife stays away)
    let invState = null;
    if (inv) {
      const m = inv.mission, va = r() * Math.PI * 2;
      const village = { x: cx + Math.cos(va) * 650, y: cy + Math.sin(va) * 650, huts: [] };
      for (let i = 0; i < 6; i++) { const ha = (i / 6) * Math.PI * 2 + r() * 0.4; village.huts.push({ x: village.x + Math.cos(ha) * (110 + r() * 60), y: village.y + Math.sin(ha) * (70 + r() * 40), s: 26 + r() * 12 }); }
      const mk = (sp, side, x, y) => ({ x, y, vx: 0, vy: 0, sp, side, hostile: side === 'invader' ? inv.side === 'native' : inv.side === 'invader',
        hp: sp.hp, wander: 0, dir: r() * 6.28, spit: 0.5 + r() * 1.5, talked: false, hurt: 0, phase: r() * 6, home: side === 'native' ? { x: village.x, y: village.y } : null });
      for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = r() * 160; aliens.push(mk(m.natives, 'native', village.x + Math.cos(a) * d, village.y + Math.sin(a) * d)); }
      const ia = va + (r() - 0.5) * 1.2; // invaders come from beyond the village
      for (let i = 0; i < 13; i++) {
        const a = ia + (r() - 0.5) * 0.9, d = 550 + r() * 300;
        aliens.push(mk(m.invaders, 'invader', Math.max(60, Math.min(SIZE - 60, village.x + Math.cos(a) * d)), Math.max(60, Math.min(SIZE - 60, village.y + Math.sin(a) * d))));
      }
      invState = { mission: m, side: inv.side, village, done: false };
    }
    scaledCache.clear();
    const threat = inv ? 0 : Planets.threat(planet, det, window.Pilot ? Pilot.level() : 1);
    for (const sp0 of (inv ? [] : det.aliens)) {
      const sp = sp0.hostile ? scaled(sp0, threat) : sp0;
      const count = sp.hostile ? 7 + ((r() * 5) | 0) + Math.max(0, threat - 2) * 2 : 4 + ((r() * 3) | 0);
      for (let i = 0; i < count; i++) {
        const p = away(sp.hostile ? 650 : 300);
        aliens.push({ ...p, vx: 0, vy: 0, sp, hostile: sp.hostile, hp: sp.hp, wander: 0, dir: r() * 6.28, spit: 1 + r() * 2, talked: false, hurt: 0, phase: r() * 6, hidden: !!sp.ambush, atkT: 0, faceX: r() < 0.5 ? -40 : 40, faceY: 0 });
      }
    }

    const raid = ctx.assault && !inv ? buildRaid(ctx.assault, det, aliens, cx, cy) : null;

    // ancient ruins (if this planet has some and they haven't been excavated)
    let ruins = null;
    if (det.ruins && !P.data.looted[planet.id] && !(det.ruins.unique && P.data.uniques[det.ruins.unique])) {
      const a = r() * Math.PI * 2, d = 900 + r() * 250;
      ruins = { x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d, progress: 0, done: false, unique: !!det.ruins.unique, pillars: [] };
      for (let i = 0; i < 8; i++) ruins.pillars.push({ a: (i / 8) * Math.PI * 2 + r() * 0.2, h: 0.3 + r() * 0.7 });
      // guardians: ancient sentinels on far-out worlds, plus local hostiles lurking nearby
      const guards = [];
      if (det.guardian) for (let i = 0; i < (det.ruins.unique ? 6 : 4); i++) guards.push(det.guardian);
      const hostileSp = det.aliens.find((x) => x.hostile);
      if (hostileSp) for (let i = 0; i < 2; i++) guards.push(hostileSp);
      guards.forEach((sp0, i) => {
        const sp = scaled(sp0, threat);
        const ga = (i / guards.length) * Math.PI * 2, gd = 130 + r() * 80;
        const gx = ruins.x + Math.cos(ga) * gd, gy = ruins.y + Math.sin(ga) * gd;
        aliens.push({ x: gx, y: gy, vx: 0, vy: 0, sp, hostile: true, hp: sp.hp, wander: 0, dir: r() * 6.28, spit: 1 + r() * 2, talked: false, hurt: 0, phase: r() * 6, home: { x: gx, y: gy } });
      });
    }

    // wormhole (rare): its own dice so the rest of the surface layout doesn't change
    let wormhole = null;
    const wh = P.wormholeAt(planet, (window.GAME && GAME.CFG.seed) || 1337);
    if (wh.exists && !inv) {
      const wr = mulberry32(det.surfaceSeed ^ 0x77e3);
      for (let tries = 0; tries < 20 && !wormhole; tries++) {
        const a = wr() * Math.PI * 2, d = 750 + wr() * 400;
        const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
        if (!ruins || Math.hypot(x - ruins.x, y - ruins.y) > 400) wormhole = { x, y, progress: 0, link: wh.link };
      }
    }

    const city = !inv && !raid && det.civ ? buildCity(det, aliens, cx, cy) : null;
    const caveSite = !inv && det.cave ? placeCave(det, cx, cy, [city, ruins, wormhole, raid]) : null;
    const treasure = !inv ? placeTreasure(det, planet, cx, cy, [city, ruins, wormhole, raid, caveSite]) : null;
    S = {
      planet, det, nodes, decor, aliens, ruins, wormhole, threat, raid, city, caveSite, treasure, cave: null, panel: null, loot: null, inv: invState, shots: [], spits: [], floats: [], gathered: {}, corpses: [],
      seen: new Set(), seenRes: new Set(),
      ship: { x: cx, y: cy },
      feat: buildFeatures(planet.type, det, cx, cy),
      pilot: { x: cx + 70, y: cy + 40, vx: 0, vy: 0, hp: P.pilotMaxHp(), maxHp: P.pilotMaxHp(), face: 1, moving: false, shootT: 0, cd: 0, hitT: 0 },
      harvest: 0, dialog: null, time: 0, prevE: false, missing: P.missingGear(det.gearNeeded), over: false,
    };
    if (S.feat.pools.length || S.feat.chasms.length) S.nodes = S.nodes.filter((n) => !S.feat.pools.concat(S.feat.chasms).some((o) => inEllipse(o, n.x, n.y, 24)));
    if (planet.type === 14) { const h = aliens.find((a) => a.hostile && !a.garrison); if (h) { S.liveSp = h.sp; S.liveCount = aliens.filter((a) => a.hostile && !a.garrison).length; } }
    if (!inv && planet.type >= 6 && !raid && !S.dialog) { const W = WORLD_TIPS[planet.type]; if (W) S.dialog = { who: World.PLANET_TYPES[planet.type].label, text: W, t: 6 }; }
    const look = P.look ? P.look() : {};
    S.look = look;
    S.pet = look.pet && window.Crew && Crew.PETS[look.pet] ? { kind: look.pet, x: S.pilot.x - 50, y: S.pilot.y + 20, face: 1, moving: false, act: 0, zapCd: 1, zap: null, healT: 0 } : null;
    if (invState) S.dialog = { who: invState.side === 'native' ? `Defend the ${invState.mission.natives.name}!` : `Raid with the ${invState.mission.invaders.name}!`,
      text: invState.side === 'native' ? `Drive off every ${invState.mission.invaders.name} invader. The village is marked on your radar.` : `Wipe out the ${invState.mission.natives.name} defenders. Your shots won't hit your allies.`, t: 6, gold: true };
    if (raid) S.dialog = { who: `🏴 Raid: ${raid.f.name} outpost`, text: `Wipe out all ${raid.total} defenders and turrets, then crack the vault. Difficulty ${'☠'.repeat(raid.diff)}. The outpost is marked on your radar.`, t: 6, gold: true };
    else if (!invState && threat >= 3) S.dialog = { who: `${'☠'.repeat(threat)} Threat ${threat}/5 — ${Planets.THREAT_NAMES[threat]} world`,
      text: threat >= 4 ? 'The wildlife here hunts in packs, and it can run you down. Stay close to your ship.' : 'Packs of hostiles roam here, and they chase hard.', t: 5 };
    float(S.pilot.x, S.pilot.y - 60, S.missing.length ? '⚠ Hazard! Missing gear' : 'Touchdown on ' + planet.name, S.missing.length ? '#ff7a6a' : '#bff');
  }

  // ---- persistent mining: Profile.data.mined[planetId] = { at: playTime of last dig, n: { node: taken }, perm: { node: taken } } ----
  const REGROW = 30 * 60; // seconds of play time after your last dig before a planet's deposits grow back
  function minedRecord(pid, create) {
    const all = P.data.mined || (P.data.mined = {}), now = (P.data.meta && P.data.meta.playTime) || 0;
    let rec = all[pid];
    if (rec && now - rec.at > REGROW) { rec.n = {}; if (!Object.keys(rec.perm).length) { delete all[pid]; rec = null; } }
    if (!rec && create) rec = all[pid] = { at: now, n: {}, perm: {} };
    return rec || null;
  }
  function recordMined(node) {
    const rec = minedRecord(S.planet.id, true);
    rec.at = (P.data.meta && P.data.meta.playTime) || 0;
    const bucket = node.res === 'relic' ? rec.perm : rec.n; // relics are gone for good
    bucket[node.i] = (bucket[node.i] || 0) + 1;
    P.save();
  }

  // ---- hostile threat levels (Planets.threat): stronger, faster, angrier, and from 4 up they hunt you ----
  //   aggro: how close you must be before they come for you · give: when they give up · cap: top speed vs. your base run speed (210)
  //   hunt: chase you anywhere, sprint while closing in, ignore guard posts · pack: one spotting you alerts the others
  const THREAT = [null,
    { hp: 1,   spd: 1,    dmg: 1,   aggro: 300,  give: 480,  cap: 0.8,  fire: 1,    pack: false, hunt: false },
    { hp: 1.5, spd: 1.15, dmg: 1.3, aggro: 450,  give: 700,  cap: 0.88, fire: 0.85, pack: false, hunt: false },
    { hp: 2.2, spd: 1.3,  dmg: 1.7, aggro: 650,  give: 1100, cap: 0.95, fire: 0.7,  pack: true,  hunt: false },
    { hp: 3.2, spd: 1.5,  dmg: 2.1, aggro: 1000, give: 1e9,  cap: 1.0,  fire: 0.55, pack: true,  hunt: true },
    { hp: 4.5, spd: 1.7,  dmg: 2.6, aggro: 1500, give: 1e9,  cap: 1.06, fire: 0.45, pack: true,  hunt: true },
  ];
  const THREAT_COLOR = ['', '#9fe8c8', '#ffe066', '#ffb84a', '#ff5a4a', '#d26bff'];
  const scaledCache = new Map();
  function scaled(sp, t) { // a tougher copy of a hostile species for this world's threat level
    if (!sp || !sp.hostile && !sp.sentinel || !t) return sp;
    const key = sp.name + ':' + t; if (scaledCache.has(key)) return scaledCache.get(key);
    const T = THREAT[t];
    const c = { ...sp, threat: t, dmgMult: T.dmg, hp: Math.max(1, Math.round(sp.hp * T.hp)), speed: Math.min((sp.speed || 80) * T.spd, 210 * T.cap), melee: (sp.melee || 1) * T.dmg };
    scaledCache.set(key, c); return c;
  }


  // ---- base raids (Missions 'assault'): an enemy outpost with walls, turrets, a garrison and a sealed vault ----
  const RAIDER_BASE = {
    greenman: { label: 'gunner', hp: 3, speed: 125, size: 14, ranged: true, shot: 'ray' },
    reptoid:  { label: 'brawler', hp: 5, speed: 135, size: 18, melee: 1.5 },
    mantis:   { label: 'slasher', hp: 4, speed: 175, size: 16, melee: 1.4 },
    cyclops:  { label: 'captain', hp: 14, speed: 85, size: 26, melee: 2.2 },
  };
  function raider(f, kind) {
    const B = RAIDER_BASE[kind];
    return { name: `${f.name} ${B.label}`, hostile: true, hue: 0, eyes: 1, size: B.size, hp: B.hp, speed: B.speed, ranged: !!B.ranged, shot: B.shot, melee: B.melee,
      look: { kind, seed: f.seed + kind.length * 97 }, kindLabel: `${f.name} ${B.label}` };
  }
  function buildRaid(m, det, aliens, cx, cy) {
    const diff = m.diff || 1, ra = mulberry32(det.surfaceSeed ^ 0x3a1d), f = m.faction;
    const a0 = ra() * Math.PI * 2, bx = cx + Math.cos(a0) * 1000, by = cy + Math.sin(a0) * 1000;
    const R = { m, diff, f, x: bx, y: by, r: 270, walls: [], vault: { x: bx, y: by, progress: 0 }, cleared: false, done: false, relic: null, total: 0, left: 0 };
    for (let i = 0; i < 16; i++) if (i % 8 !== 0) R.walls.push((i / 16) * Math.PI * 2 + a0); // two gates
    const mk = (sp, x, y, extra) => { aliens.push(Object.assign({ x, y, vx: 0, vy: 0, sp, hostile: true, hp: sp.hp, wander: 0, dir: ra() * 6.28, spit: 1 + ra() * 2, talked: false, hurt: 0, phase: ra() * 6, atkT: 0, faceX: 40, faceY: 0, home: { x: bx, y: by }, garrison: true }, extra || {})); R.total++; };
    const kinds = ['greenman', 'reptoid', 'greenman', 'mantis', 'greenman', 'reptoid'];
    for (let i = 0; i < 5 + diff * 3; i++) { const a = ra() * 6.28, d = 40 + ra() * 190; mk(scaled(raider(f, kinds[i % kinds.length]), diff), bx + Math.cos(a) * d, by + Math.sin(a) * d); }
    if (diff >= 3) { const cap = Object.assign({}, scaled(raider(f, 'cyclops'), diff)); cap.hp = Math.round(cap.hp * 2); cap.kindLabel = `${f.name} raid captain`; mk(cap, bx + 40, by - 50, { captain: true }); }
    for (let i = 0; i < diff + 1; i++) {
      const a = (i / (diff + 1)) * Math.PI * 2 + 0.4;
      mk({ name: `${f.name} turret`, hostile: true, hue: 0, eyes: 1, size: 22, hp: 6 + diff * 3, speed: 0, rooted: true, ranged: true, shot: 'ray', kindLabel: 'defense turret', threat: diff, dmgMult: 1 + 0.3 * diff },
        bx + Math.cos(a) * 200, by + Math.sin(a) * 200, { turret: true });
    }
    R.left = R.total;
    return R;
  }
  function updateRaid(dt) {
    const R = S.raid; if (!R) return;
    R.left = S.aliens.reduce((n, a) => n + (a.garrison ? 1 : 0), 0);
    if (!R.cleared && R.left === 0) { R.cleared = true; S.dialog = { who: '🏴 Outpost cleared!', text: 'Every defender is down. Crack their vault (hold E) to claim the artifact.', t: 5, gold: true }; Sfx.play('mission'); }
  }
  function crackVault() {
    const R = S.raid; R.done = true;
    R.relic = R.m.relic = Relics.roll(R.diff, R.m.relicSeed);
    const rar = Relics.rarityOf(R.relic);
    S.dialog = { who: `★ ${rar.name.toUpperCase()} ARTIFACT ★`, text: `${R.relic.name} — ${Relics.describe(R.relic)}`, gift: 'Get back to your ship to finish the raid and keep it!', t: 8, gold: true };
    Sfx.play('levelUp'); float(R.x, R.y - 80, rar.name + ' artifact!', rar.color);
  }
  function drawRaidBase(ctx, X, Y, z) {
    const R = S.raid, col = R.f.color;
    ctx.fillStyle = 'rgba(30,26,34,0.55)'; ctx.beginPath(); ctx.ellipse(X, Y, (R.r + 40) * z, (R.r + 40) * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2; for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.arc(X, Y, R.r * z * i / 4, 0, Math.PI * 2); ctx.stroke(); }
    for (const a of R.walls) { // barricades
      ctx.save(); ctx.translate(X + Math.cos(a) * R.r * z, Y + Math.sin(a) * R.r * z); ctx.rotate(a + Math.PI / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(-36 * z, -6 * z, 72 * z, 22 * z);
      ctx.fillStyle = '#4b4f58'; ctx.fillRect(-36 * z, -14 * z, 72 * z, 22 * z); ctx.fillStyle = '#6a707c'; ctx.fillRect(-36 * z, -14 * z, 72 * z, 5 * z);
      ctx.fillStyle = col; ctx.fillRect(-36 * z, -2 * z, 72 * z, 4 * z);
      for (let i = -1; i <= 1; i++) { ctx.fillStyle = '#2a2d33'; ctx.fillRect((i * 24 - 2) * z, -10 * z, 4 * z, 14 * z); }
      ctx.restore();
    }
    // vault
    const v = R.vault, vx = X, vy = Y, open = R.done;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(vx, vy + 14 * z, 46 * z, 12 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3e47'; ctx.fillRect(vx - 40 * z, vy - 36 * z, 80 * z, 50 * z);
    ctx.fillStyle = open ? '#20232a' : '#545a66'; ctx.fillRect(vx - 34 * z, vy - (open ? 50 : 30) * z, 68 * z, (open ? 10 : 38) * z);
    ctx.strokeStyle = R.cleared ? (open ? '#ffd24a' : '#5ee08a') : '#ff5a4a'; ctx.lineWidth = 3 * z;
    ctx.beginPath(); ctx.arc(vx, vy - 12 * z, 9 * z, 0, Math.PI * 2); ctx.stroke();
    if (open) { const g = ctx.createRadialGradient(vx, vy - 20 * z, 0, vx, vy - 20 * z, 40 * z); g.addColorStop(0, 'rgba(255,220,120,0.7)'); g.addColorStop(1, 'rgba(255,220,120,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(vx, vy - 20 * z, 40 * z, 0, Math.PI * 2); ctx.fill(); }
    // faction banner
    const fx = vx + 60 * z, fy = vy - 10 * z;
    ctx.fillStyle = '#2a2d33'; ctx.fillRect(fx - 1.5 * z, fy - 70 * z, 3 * z, 74 * z);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(fx, fy - 70 * z); ctx.lineTo(fx + (30 + Math.sin(S.time * 3) * 3) * z, fy - 60 * z); ctx.lineTo(fx, fy - 50 * z); ctx.fill();
  }
  function drawTurret(ctx, a, X, Y, z) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y + 2 * z, 24 * z, 8 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3e47'; ctx.fillRect(X - 18 * z, Y - 12 * z, 36 * z, 14 * z);
    const ang = Math.atan2(a.faceY || 0, a.faceX || 1), hx = X, hy = Y - 22 * z;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(ang);
    ctx.fillStyle = '#2a2d33'; ctx.fillRect(0, -4 * z, 26 * z, 8 * z); ctx.fillStyle = S.raid ? S.raid.f.color : '#f55'; ctx.fillRect(22 * z, -3 * z, 5 * z, 6 * z);
    ctx.restore();
    ctx.fillStyle = a.hurt > 0 ? '#fff' : '#5d636f'; ctx.beginPath(); ctx.arc(hx, hy, 11 * z, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = a.atkT > 0 ? '#ffd24a' : '#ff5a4a'; ctx.beginPath(); ctx.arc(hx, hy, 3.5 * z, 0, Math.PI * 2); ctx.fill();
  }


  // ---- special world features (lava pools, chasms, lightning, regrowing life) ----
  function buildFeatures(type, det, cx, cy) {
    const q = mulberry32(det.surfaceSeed ^ 0x5eed), F = { type, pools: [], chasms: [], bolts: [], next: 3, regrow: 20 };
    const spot = (min) => { for (;;) { const x = 120 + q() * (SIZE - 240), y = 120 + q() * (SIZE - 240); if (Math.hypot(x - cx, y - cy) > min) return { x, y }; } };
    if (type === 6) for (let i = 0; i < 18; i++) F.pools.push({ ...spot(280), rx: 50 + q() * 90, ry: 30 + q() * 50, ph: q() * 6 });
    if (type === 15) for (let i = 0; i < 11; i++) F.chasms.push({ ...spot(340), rx: 120 + q() * 200, ry: 26 + q() * 30, rot: q() * Math.PI, ph: q() * 6 });
    return F;
  }
  const inEllipse = (o, x, y, pad) => {
    const c = Math.cos(-(o.rot || 0)), s = Math.sin(-(o.rot || 0)), dx = x - o.x, dy = y - o.y;
    const u = dx * c - dy * s, v = dx * s + dy * c, a = o.rx + (pad || 0), b = o.ry + (pad || 0);
    return (u * u) / (a * a) + (v * v) / (b * b) < 1;
  };
  function updateFeatures(dt) {
    const F = S.feat, pl = S.pilot; if (!F) return;
    if (F.pools.length && F.pools.some((o) => inEllipse(o, pl.x, pl.y))) {
      pl.hp -= 45 * dt * (P.has('magmasuit') || P.has('exosuit') ? 0.25 : 1) * (1 - 0.25 * P.skill('survival')); pl.hitT = Math.max(pl.hitT, 0.12);
      if ((S.burnT = (S.burnT || 0) - dt) <= 0) { S.burnT = 0.8; float(pl.x, pl.y - 70, 'Burning!', '#ff8a3a'); Sfx.play('pilotHurt'); }
    }
    if (F.type === 10) { // lightning: a warning ring, then the strike
      F.next -= dt;
      if (F.next <= 0) {
        F.next = 1.2 + Math.random() * 2.2;
        const a = Math.random() * 6.28, d = Math.random() < (P.has('lightningrod') ? 0.06 : 0.35) ? Math.random() * 40 : 80 + Math.random() * 300;
        F.bolts.push({ x: pl.x + Math.cos(a) * d, y: pl.y + Math.sin(a) * d, t: 1.1, flash: 0 });
      }
      for (let i = F.bolts.length - 1; i >= 0; i--) {
        const b = F.bolts[i];
        if (b.t > 0) {
          b.t -= dt;
          if (b.t <= 0) {
            b.flash = 0.3; Sfx.play('zap', b); Sfx.play('explode', b, { vol: 0.5 });
            if (Math.hypot(pl.x - b.x, pl.y - b.y) < 80) { pl.hp -= 34 * (P.has('stormsuit') ? 0.5 : 1) * (1 - 0.25 * P.skill('survival')); pl.hitT = 0.3; float(pl.x, pl.y - 70, 'Struck by lightning!', '#d8e0ff'); }
            for (const a2 of S.aliens) if (Math.hypot(a2.x - b.x, a2.y - b.y) < 80) { a2.hp -= 4; a2.hurt = 0.2; }
          }
        } else if ((b.flash -= dt) <= 0) F.bolts.splice(i, 1);
      }
    }
    if (F.type === 14 && S.liveSp) { // living worlds grow their hunters back
      F.regrow -= dt;
      if (F.regrow <= 0) {
        F.regrow = 18;
        const n = S.aliens.filter((a) => a.hostile && !a.garrison).length;
        if (n < S.liveCount) {
          const a = Math.random() * 6.28, x = Math.max(60, Math.min(SIZE - 60, pl.x + Math.cos(a) * 600)), y = Math.max(60, Math.min(SIZE - 60, pl.y + Math.sin(a) * 600));
          S.aliens.push({ x, y, vx: 0, vy: 0, sp: S.liveSp, hostile: true, hp: S.liveSp.hp, wander: 0, dir: a, spit: 2, talked: false, hurt: 0, phase: 0, atkT: 0, faceX: 40, faceY: 0 });
          float(x, y - 50, 'Something grew back…', '#ff8aa8');
        }
      }
    }
  }
  function drawFeatures(ctx, sx, sy, z, W, H, onScreen) {
    const F = S.feat; if (!F) return;
    const t = S.time;
    if (F.type === 16) { // derelict station: deck plating
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
      const g = 120, x0 = Math.floor(S.view.toWorldX(0) / g) * g, y0 = Math.floor(S.view.toWorldY(0) / g) * g;
      for (let x = x0; x < S.view.toWorldX(W) + g; x += g) { ctx.beginPath(); ctx.moveTo(sx(x), 0); ctx.lineTo(sx(x), H); ctx.stroke(); }
      for (let y = y0; y < S.view.toWorldY(H) + g; y += g) { ctx.beginPath(); ctx.moveTo(0, sy(y)); ctx.lineTo(W, sy(y)); ctx.stroke(); }
    }
    for (const o of F.pools) {
      if (!onScreen(o.x, o.y, o.rx * z + 40)) continue;
      const X = sx(o.x), Y = sy(o.y), p = 0.5 + 0.5 * Math.sin(t * 2 + o.ph);
      ctx.fillStyle = 'rgba(255,90,20,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y, (o.rx + 18) * z, (o.ry + 14) * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c42a08'; ctx.beginPath(); ctx.ellipse(X, Y, o.rx * z, o.ry * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(255,${150 + p * 60 | 0},40,0.85)`; ctx.beginPath(); ctx.ellipse(X - o.rx * 0.15 * z, Y - o.ry * 0.1 * z, o.rx * 0.65 * z, o.ry * 0.55 * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,160,0.8)'; ctx.beginPath(); ctx.arc(X + Math.sin(t * 1.3 + o.ph) * o.rx * 0.4 * z, Y + Math.cos(t + o.ph) * o.ry * 0.3 * z, 4 * z * (0.5 + p), 0, Math.PI * 2); ctx.fill();
    }
    for (const o of F.chasms) {
      if (!onScreen(o.x, o.y, o.rx * z + 40)) continue;
      ctx.save(); ctx.translate(sx(o.x), sy(o.y)); ctx.rotate(o.rot);
      ctx.fillStyle = 'rgba(176,128,255,0.18)'; ctx.beginPath(); ctx.ellipse(0, 0, (o.rx + 14) * z, (o.ry + 12) * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#05030c'; ctx.beginPath(); ctx.ellipse(0, 0, o.rx * z, o.ry * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      for (let i = 0; i < 6; i++) { const u = ((i * 37 + o.ph * 50) % 100) / 100 - 0.5; ctx.fillRect(u * o.rx * 1.4 * z, Math.sin(i * 2 + o.ph) * o.ry * 0.4 * z, 1.5, 1.5); }
      ctx.restore();
    }
  }
  function drawFeaturesTop(ctx, sx, sy, z, W, H) {
    const F = S.feat; if (!F) return;
    for (const b of F.bolts) {
      const X = sx(b.x), Y = sy(b.y);
      if (b.t > 0) {
        const k = 1 - b.t / 1.1;
        ctx.strokeStyle = 'rgba(220,230,255,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
        ctx.beginPath(); ctx.ellipse(X, Y, 80 * z, 40 * z, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = `rgba(200,215,255,${0.1 + k * 0.3})`; ctx.beginPath(); ctx.ellipse(X, Y, 80 * z * k, 40 * z * k, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.shadowColor = '#9ab0ff'; ctx.shadowBlur = 18;
        ctx.beginPath(); let x = X + (Math.random() - 0.5) * 60, y = -10; ctx.moveTo(x, y);
        while (y < Y) { y = Math.min(Y, y + 40 + Math.random() * 40); x += (Math.random() - 0.5) * 50; if (y >= Y) x = X; ctx.lineTo(x, y); }
        ctx.stroke(); ctx.shadowBlur = 0;
        ctx.fillStyle = `rgba(200,215,255,${b.flash})`; ctx.fillRect(0, 0, W, H);
      }
    }
    if (F.type === 12) { // fungal: drifting glowing spores
      for (let i = 0; i < 40; i++) {
        const px = (i * 173 + S.time * (12 + i % 7 * 3)) % (W + 40) - 20, py = (i * 97 + Math.sin(S.time * 0.6 + i) * 30 + S.time * 8) % (H + 40) - 20;
        ctx.fillStyle = `rgba(255,${150 + (i % 5) * 20},240,${0.25 + 0.2 * Math.sin(S.time * 2 + i)})`; ctx.beginPath(); ctx.arc(px, py, 2 + (i % 3), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = `rgba(160,60,200,${0.07 + 0.03 * Math.sin(S.time)})`; ctx.fillRect(0, 0, W, H);
    }
    if (F.type === 10) { ctx.fillStyle = 'rgba(20,24,60,0.12)'; ctx.fillRect(0, 0, W, H); }
  }


  // =================== civilizations (towns & advanced cities) ===================
  const CITY_LINES = ['Welcome, traveler. Our trainer teaches those who can pay.', 'The elder always has work for capable pilots.', 'Our engineers make things you will never find in a shop.', 'Mind the guards. They do not like blasters drawn in the plaza.', 'Few outsiders make it this far. Rest a while.'];
  function buildCity(det, aliens, cx, cy) {
    const q = mulberry32(det.surfaceSeed ^ 0xc17c), C = det.civ, big = C.tier === 'city';
    const a0 = q() * Math.PI * 2, x = cx + Math.cos(a0) * 900, y = cy + Math.sin(a0) * 900, R = big ? 330 : 230;
    const city = { x, y, R, tier: C.tier, name: C.name, hue: C.hue, skills: C.skills, buildings: [] };
    const n = big ? 11 : 6;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + q() * 0.25, d = R * (0.78 + q() * 0.18);
      city.buildings.push({ x: x + Math.cos(ang) * d, y: y + Math.sin(ang) * d * 0.8, kind: big ? ['tower', 'dome', 'hall', 'tower'][i % 4] : ['hut', 'dome'][i % 2], s: big ? 34 + q() * 26 : 26 + q() * 12, lit: q() * 6 });
    }
    const mk = (px, py, extra) => aliens.push(Object.assign({ x: px, y: py, vx: 0, vy: 0, sp: C.people, hostile: false, hp: C.people.hp, wander: 0, dir: q() * 6.28, spit: 2, talked: false, hurt: 0, phase: q() * 6, atkT: 0, faceX: 40, faceY: 0, home: { x, y }, citizen: true }, extra || {}));
    for (let i = 0; i < (big ? 9 : 5); i++) { const a = q() * 6.28, d = q() * R * 0.6; mk(x + Math.cos(a) * d, y + Math.sin(a) * d); }
    mk(x - 80, y + 20, { npc: 'trainer', stay: true, faceX: 40 });
    mk(x + 80, y + 20, { npc: 'elder', stay: true, faceX: -40, flip: -1 });
    return city;
  }
  function drawCityGround(ctx, sx, sy, z) {
    const c = S.city, X = sx(c.x), Y = sy(c.y);
    ctx.fillStyle = `hsla(${c.hue},15%,${c.tier === 'city' ? 62 : 45}%,0.55)`;
    ctx.beginPath(); ctx.ellipse(X, Y, (c.R + 60) * z, (c.R + 60) * 0.8 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `hsla(${c.hue},30%,75%,0.35)`; ctx.lineWidth = 2;
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.ellipse(X, Y, c.R * i / 3.4 * z, c.R * i / 3.4 * 0.8 * z, 0, 0, Math.PI * 2); ctx.stroke(); }
    if (c.tier === 'city') { // glowing plaza emblem
      ctx.strokeStyle = `hsla(${c.hue},90%,70%,${0.4 + 0.2 * Math.sin(S.time * 2)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(X, Y, 40 * z, 32 * z, 0, 0, Math.PI * 2); ctx.stroke();
    }
  }
  function drawBuilding(ctx, b, X, Y, z) {
    const h = S.city.hue, s = b.s * z, wall = `hsl(${h},18%,58%)`, dark = `hsl(${h},20%,34%)`, glow = `hsl(${(h + 40) % 360},95%,70%)`;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X + s * 0.15, Y + 3 * z, s * 1.1, s * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    if (b.kind === 'tower') {
      const H = s * 3.2;
      ctx.fillStyle = dark; ctx.fillRect(X - s * 0.55, Y - H, s * 1.1, H); ctx.fillStyle = wall; ctx.fillRect(X - s * 0.55, Y - H, s * 0.7, H);
      for (let r = 1; r < 7; r++) for (let c = 0; c < 2; c++) { const on = Math.sin(b.lit + r * 3 + c * 5) > -0.2; ctx.fillStyle = on ? glow : 'rgba(0,0,0,0.35)'; ctx.fillRect(X - s * 0.4 + c * s * 0.45, Y - H + r * H / 7.5, s * 0.22, s * 0.25); }
      ctx.fillStyle = dark; ctx.fillRect(X - 1.5 * z, Y - H - s * 0.8, 3 * z, s * 0.8);
      ctx.fillStyle = Math.sin(S.time * 4 + b.lit) > 0 ? '#ff5a4a' : '#5a1a1a'; ctx.beginPath(); ctx.arc(X, Y - H - s * 0.8, 3 * z, 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'dome' || b.kind === 'hut') {
      const hut = b.kind === 'hut';
      ctx.fillStyle = hut ? '#7a5a3a' : wall; ctx.beginPath(); ctx.ellipse(X, Y, s, s * 0.95, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = hut ? '#5a3e26' : dark; ctx.fillRect(X - s, Y - 2 * z, s * 2, 4 * z);
      if (!hut) { ctx.fillStyle = `hsla(${(h + 40) % 360},90%,75%,0.5)`; ctx.beginPath(); ctx.ellipse(X - s * 0.3, Y - s * 0.55, s * 0.3, s * 0.18, -0.4, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = hut ? '#2a1a10' : glow; ctx.beginPath(); ctx.ellipse(X + s * 0.2, Y - s * 0.25, s * 0.22, s * 0.3, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(X + s * 0.2 - s * 0.22, Y - s * 0.26, s * 0.44, s * 0.26);
    } else { // hall
      const W2 = s * 1.4, H = s * 1.3;
      ctx.fillStyle = wall; ctx.fillRect(X - W2, Y - H, W2 * 2, H); ctx.fillStyle = dark;
      ctx.beginPath(); ctx.moveTo(X - W2 - 6 * z, Y - H); ctx.lineTo(X, Y - H - s * 0.8); ctx.lineTo(X + W2 + 6 * z, Y - H); ctx.fill();
      for (let i = -2; i <= 2; i++) { ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(X + i * W2 * 0.38 - 2 * z, Y - H, 4 * z, H); }
      ctx.fillStyle = glow; ctx.fillRect(X - s * 0.25, Y - s * 0.7, s * 0.5, s * 0.7);
    }
  }

  // --- city panel (trainer & elder) ---
  let panelEl = null;
  function panel(html) {
    if (!panelEl) {
      panelEl = document.createElement('div'); panelEl.id = 'civPanel';
      panelEl.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,92vw);max-height:84vh;overflow:auto;background:rgba(14,20,40,0.97);border:1px solid #3a5a8a;border-radius:14px;padding:18px 20px;color:#dfe8ff;font:14px/1.45 "Trebuchet MS",sans-serif;z-index:60;box-shadow:0 10px 40px rgba(0,0,0,0.6)';
      document.body.appendChild(panelEl);
      panelEl.addEventListener('click', onPanelClick);
      window.addEventListener('keydown', (e) => { if (S && S.panel && (e.key === 'Escape' || e.key.toLowerCase() === 'e') && !e.repeat) { e.stopImmediatePropagation(); e.preventDefault(); closePanel(); } }, true);
    }
    panelEl.innerHTML = html + '<div style="text-align:right;margin-top:12px"><button data-c="close" style="' + BTN + '">Close (Esc)</button></div>';
    panelEl.style.display = 'block';
  }
  const BTN = 'background:#1e3a5f;color:#dfe8ff;border:1px solid #4a7ab0;border-radius:8px;padding:6px 14px;font:inherit;cursor:pointer';
  const BTN_GOLD = 'background:#4a3a10;color:#ffe08a;border:1px solid #b08a2a;border-radius:8px;padding:6px 14px;font:inherit;cursor:pointer';
  function closePanel() { if (panelEl) panelEl.style.display = 'none'; if (S) { S.panel = null; S.prevE = true; } }
  function openPanel(kind) { S.panel = kind; Sfx.play('open'); renderPanel(); }
  function renderPanel() {
    const c = S.city, P2 = window.Planets;
    if (S.panel === 'trainer') {
      const max = c.tier === 'city' ? 3 : 2;
      let h = `<h3 style="margin:0 0 4px;color:#7fe8ff">🎓 Trainer of ${c.name}</h3><p style="color:#8b9bc0;margin:0 0 12px">“I can teach you what we know. Skills stay with you forever.” ${c.tier === 'city' ? '(teaches up to level 3)' : '(a town trainer only teaches up to level 2)'}</p>`;
      for (const k of c.skills) {
        const sk = P2.SKILLS[k], lv = P.skill(k), cost = P.skillCost(k), can = lv < max && P.data.credits >= cost;
        h += `<div style="border:1px solid #2a3a5a;border-radius:10px;padding:10px 12px;margin-bottom:8px"><b>${sk.name}</b> <span style="color:#ffd24a">${'★'.repeat(lv)}</span><span style="color:#3a4a6a">${'★'.repeat(Math.max(0, 3 - lv))}</span><br><span style="color:#8b9bc0">${sk.per} per level</span><br>`
          + (lv >= max ? `<span style="color:#5ee08a">${lv >= 3 ? 'Mastered' : 'Learned all this town can teach'}</span>` : `<button data-c="learn" data-k="${k}" style="${can ? BTN_GOLD : BTN};margin-top:6px" ${can ? '' : 'disabled'}>Learn level ${lv + 1} · ${cost.toLocaleString()} cr</button>`) + '</div>';
      }
      h += `<p style="color:#8b9bc0;margin:6px 0 0">Credits: <b style="color:#ffd24a">${P.data.credits.toLocaleString()}</b></p>`;
      panel(h);
    } else if (S.panel === 'elder') {
      const q = elderQuest();
      let h = `<h3 style="margin:0 0 4px;color:#ffd24a">📜 Elder of ${c.name}</h3>`;
      if (!q) h += '<p>“You have done more for us than we could ever repay. Go well, friend.”</p>';
      else {
        const rw = q.reward ? P2.SPECIALS[q.reward] : null, rewardTxt = (rw ? `<b style="color:#c49bff">${rw.name}</b> (${rw.desc}) + ` : '') + `<b style="color:#ffd24a">${q.credits.toLocaleString()} cr</b>`;
        const ask = q.type === 'gather' ? `bring me <b>${q.n} ${RESOURCES[q.res].name}</b>` : `slay the beast that lairs in the <b>${q.caveName}</b> on <b>${q.target.name}</b> (${(Math.hypot(q.target.x - S.planet.x, q.target.y - S.planet.y) / 1000).toFixed(1)}k away)`;
        h += `<p>“${q.type === 'gather' ? 'Our forges are hungry.' : 'A monster terrorizes our hunters.'} If you ${ask}, I will give you something no shop in the galaxy sells.”</p><p>Reward: ${rewardTxt}</p>`;
        if (q.status === 'offered') h += `<button data-c="accept" style="${BTN_GOLD}">Accept the quest</button>`;
        else if (q.type === 'gather') { const have = (P.data.pack[q.res] || 0) + (P.data.cargo[q.res] || 0); h += `<p style="color:#8b9bc0">You have ${have} / ${q.n} (pack + ship hold).</p>` + (have >= q.n ? `<button data-c="claim" style="${BTN_GOLD}">Hand them over</button>` : ''); }
        else h += P.data.cavesCleared[q.target.id] ? `<button data-c="claim" style="${BTN_GOLD}">“The beast is dead.” (claim reward)</button>` : '<p style="color:#8b9bc0">Course is marked on your map. Find the cave on its surface.</p>';
      }
      panel(h);
    }
  }
  function onPanelClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    const c = b.dataset.c;
    if (c === 'close') return closePanel();
    if (c === 'learn') {
      const k = b.dataset.k, cost = P.skillCost(k);
      if (P.data.credits < cost) return;
      P.data.credits -= cost; P.learnSkill(k); Sfx.play('levelUp');
      S.pilot.maxHp = P.pilotMaxHp();
      float(S.pilot.x, S.pilot.y - 80, `Learned ${window.Planets.SKILLS[k].name} ${P.skill(k)}!`, '#7fe8ff');
    }
    const q = P.data.cityQuests[S.planet.id];
    if (c === 'accept' && q) {
      q.status = 'active'; Sfx.play('mission');
      if (q.type === 'cave' && window.GAME) GAME.waypoint = { id: q.target.id, x: q.target.x, y: q.target.y, r: q.target.r, name: q.target.name };
      P.save();
    }
    if (c === 'claim' && q) {
      if (q.type === 'gather') { let need = q.n; const fromPack = Math.min(need, P.data.pack[q.res] || 0); P.data.pack[q.res] -= fromPack; need -= fromPack; if (!P.data.pack[q.res]) delete P.data.pack[q.res]; if (need) { P.data.cargo[q.res] -= need; if (!P.data.cargo[q.res]) delete P.data.cargo[q.res]; } }
      if (q.reward) P.data.owned[q.reward] = true;
      P.data.credits += q.credits; q.status = 'done'; q.count = (q.count || 0) + 1;
      const xp = window.Pilot ? Pilot.gain(120 + 40 * q.count, `Completed a quest for ${S.city.name}`, S.planet) : 0;
      P.adjustKarma(3, `Helped the people of ${S.city.name}`); Sfx.play('levelUp');
      const rw = q.reward ? window.Planets.SPECIALS[q.reward] : null;
      S.dialog = { who: `📜 ${S.city.name} is grateful`, text: rw ? `You received the ${rw.name}! ${rw.kind === 'weapon' ? 'Equip it in Hold & Gear.' : ''}` : 'The elder pays you well.', gift: `+${q.credits.toLocaleString()} cr${xp ? ` · +${xp} XP` : ''}`, t: 7, gold: true };
      S.pilot.maxHp = P.pilotMaxHp(); P.save();
    }
    renderPanel();
  }
  // the elder's quest for this city (made on first visit; a second one after the first is done)
  function elderQuest() {
    const pid = S.planet.id, Q = P.data.cityQuests = P.data.cityQuests || {};
    let q = Q[pid];
    if (q && q.status !== 'done') return q;
    const done = q ? q.count || 0 : 0;
    if (done >= 2) return null;
    const r = mulberry32(S.det.surfaceSeed ^ (0x9e37 + done * 7919)), SP = window.Planets.SPECIALS;
    const pool = Object.keys(SP).filter((k) => SP[k].from !== 'cave' && !P.data.owned[k]);
    const reward = pool.length ? pool[(r() * pool.length) | 0] : null;
    let target = null, caveName = '';
    if (window.GAME && r() < 0.55) {
      const seed = GAME.CFG.seed, cands = GAME.universe.planetsNear(S.planet.x, S.planet.y, 20000).filter((p) => p.id !== pid && !P.data.cavesCleared[p.id] && window.Planets.details(p, seed).cave);
      cands.sort((u, v) => Math.hypot(u.x - S.planet.x, u.y - S.planet.y) - Math.hypot(v.x - S.planet.x, v.y - S.planet.y));
      if (cands.length) { const p = cands[Math.min(cands.length - 1, (r() * 3) | 0)]; target = { id: p.id, x: p.x, y: p.y, r: p.r, name: p.name }; caveName = window.Planets.details(p, seed).cave.name; }
    }
    const dist = Math.hypot(S.planet.x, S.planet.y), credits = Math.round((800 + dist / 30) * (1 + done * 0.5) / 50) * 50;
    if (target) q = { type: 'cave', target, caveName, reward, credits: credits * 2, status: 'offered', count: done };
    else {
      const res = Object.keys(RESOURCES).filter((k) => { const R = RESOURCES[k]; return !R.good && R.tier >= 2 && R.tier <= 3 && !['relic', 'contraband', 'hide'].includes(k) && !S.det.resources.includes(k); });
      const k = res[(r() * res.length) | 0], t3 = RESOURCES[k].tier === 3;
      q = { type: 'gather', res: k, n: t3 ? 3 + ((r() * 3) | 0) : 6 + ((r() * 5) | 0), reward, credits, status: 'offered', count: done };
    }
    Q[pid] = q; P.save();
    return q;
  }


  // =================== buried treasure (tips bought in station bars) ===================
  function placeTreasure(det, planet, cx, cy, avoid) {
    const T = (P.data.treasures || {})[planet.id]; if (!T || T.found) return null;
    const q = mulberry32(det.surfaceSeed ^ 0x7e45);
    for (let i = 0; i < 40; i++) {
      const a = q() * Math.PI * 2, d = 600 + q() * 550, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (avoid.every((o) => !o || Math.hypot(o.x - x, o.y - y) > 380)) return { x, y, progress: 0, T };
    }
    return { x: cx + 700, y: cy, progress: 0, T };
  }
  function digTreasure() {
    const tr = S.treasure, T = tr.T, tier = T.tier || 1, r = mulberry32((T.seed || 7) ^ 0x51ab), parts = [];
    T.found = true; S.treasure = null;
    const cr = Math.round((600 + 550 * tier) * (1 + r()) / 10) * 10; P.data.credits += cr; parts.push(`${cr.toLocaleString()} cr`);
    const rare = ['gold', 'platinum', 'diamonds', 'voidcrystal', 'gravshard', 'darkmatter'][Math.min(5, tier + ((r() * 2) | 0))], n = 3 + ((r() * 3) | 0);
    const got = P.addPack(rare, n); if (got) parts.push(`${got} ${RESOURCES[rare].name}`); if (got < n) S.nodes.push({ x: tr.x + 40, y: tr.y, res: rare, amount: n - got, seed: 1, dropped: true });
    const SP = window.Planets.SPECIALS, pool = Object.keys(SP).filter((k) => !P.data.owned[k]);
    if (pool.length && r() < 0.3 + tier * 0.05) { const k = pool[(r() * pool.length) | 0]; P.data.owned[k] = true; parts.push(`★ ${SP[k].name}`); }
    if (window.Relics && r() < 0.25 + tier * 0.06) { const x = Relics.add(Relics.roll(Math.min(5, tier + 1), (r() * 1e9) | 0)); parts.push(`${Relics.rarityOf(x).name} artifact: ${x.name}`); }
    const xp = window.Pilot ? Pilot.gain(60 + tier * 30, 'Dug up a hidden stash', S.planet) : 0;
    S.pilot.maxHp = P.pilotMaxHp(); P.save(); Sfx.play('coins');
    S.dialog = { who: `💰 ${T.from ? T.from + "'s tip paid off!" : 'Buried treasure!'}`, text: parts.join(' · '), gift: xp ? `+${xp} XP` : '', t: 8, gold: true };
    float(tr.x, tr.y - 60, 'Treasure!', '#ffd24a');
  }
  function drawTreasure(ctx, X, Y, z) {
    ctx.strokeStyle = '#b8862a'; ctx.lineWidth = 5 * z; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X - 16 * z, Y - 10 * z); ctx.lineTo(X + 16 * z, Y + 10 * z); ctx.moveTo(X + 16 * z, Y - 10 * z); ctx.lineTo(X - 16 * z, Y + 10 * z); ctx.stroke();
    ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2.5 * z; ctx.stroke(); ctx.lineCap = 'butt';
    for (let i = 0; i < 3; i++) { const a = S.time * 2 + i * 2.1, rr = 26 * z; ctx.fillStyle = `rgba(255,230,140,${0.5 + 0.5 * Math.sin(S.time * 5 + i)})`; ctx.fillRect(X + Math.cos(a) * rr - 2, Y - 10 * z + Math.sin(a) * rr * 0.5 - 2, 4, 4); }
  }

  // =================== caves & cave bosses ===================
  const CAVE_PAL = ['#1c1820', '#28222c', '#120e16'];
  function placeCave(det, cx, cy, avoid) {
    const q = mulberry32(det.cave.seed);
    for (let i = 0; i < 30; i++) {
      const a = q() * Math.PI * 2, d = 650 + q() * 450, x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
      if (avoid.every((o) => !o || Math.hypot(o.x - x, o.y - y) > 450)) return { x, y, name: det.cave.name, diff: det.cave.diff };
    }
    return { x: cx - 800, y: cy, name: det.cave.name, diff: det.cave.diff };
  }
  function drawCaveMouth(ctx, X, Y, z) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y + 6 * z, 110 * z, 26 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a4248'; ctx.beginPath(); ctx.moveTo(X - 110 * z, Y + 8 * z); ctx.quadraticCurveTo(X - 90 * z, Y - 90 * z, X - 10 * z, Y - 100 * z); ctx.quadraticCurveTo(X + 80 * z, Y - 96 * z, X + 112 * z, Y + 8 * z); ctx.fill();
    ctx.fillStyle = '#5e5660'; ctx.beginPath(); ctx.moveTo(X - 100 * z, Y - 10 * z); ctx.quadraticCurveTo(X - 80 * z, Y - 80 * z, X - 10 * z, Y - 92 * z); ctx.lineTo(X - 20 * z, Y - 70 * z); ctx.fill();
    ctx.fillStyle = '#07050a'; ctx.beginPath(); ctx.moveTo(X - 52 * z, Y + 8 * z); ctx.quadraticCurveTo(X - 46 * z, Y - 58 * z, X, Y - 62 * z); ctx.quadraticCurveTo(X + 46 * z, Y - 58 * z, X + 52 * z, Y + 8 * z); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.fillStyle = '#5e5660'; const tx = X - 36 * z + i * 18 * z; ctx.beginPath(); ctx.moveTo(tx - 4 * z, Y - 50 * z + Math.abs(i - 2) * 6 * z); ctx.lineTo(tx + 4 * z, Y - 50 * z + Math.abs(i - 2) * 6 * z); ctx.lineTo(tx, Y - 36 * z + Math.abs(i - 2) * 6 * z); ctx.fill(); }
    if (!P.data.cavesCleared[S.planet.id]) { ctx.fillStyle = `rgba(255,60,40,${0.5 + 0.4 * Math.sin(S.time * 3)})`; ctx.beginPath(); ctx.arc(X - 12 * z, Y - 22 * z, 3 * z, 0, Math.PI * 2); ctx.arc(X + 12 * z, Y - 22 * z, 3 * z, 0, Math.PI * 2); ctx.fill(); }
  }
  function enterCave() {
    const site = S.caveSite, pl = S.pilot, diff = site.diff, q = mulberry32(S.det.cave.seed ^ ((S.time * 1000) | 0));
    S.saved = { aliens: S.aliens, nodes: S.nodes, decor: S.decor, feat: S.feat, ship: S.ship, ruins: S.ruins, wormhole: S.wormhole, raid: S.raid, city: S.city, corpses: S.corpses, caveSite: S.caveSite };
    const C = { x: SIZE / 2, y: SIZE / 2, R: 720, diff, name: site.name, entry: { x: SIZE / 2, y: SIZE / 2 + 640 }, chest: null, opened: false, boss: null };
    S.aliens = []; S.nodes = []; S.decor = []; S.corpses = []; S.ruins = null; S.wormhole = null; S.raid = null; S.city = null; S.caveSite = null; S.spits = []; S.shots = [];
    S.feat = { type: -1, pools: [], chasms: [], bolts: [], next: 99, regrow: 99 }; S.ship = { x: -9e4, y: -9e4 };
    const inCave = (minR, maxR, ang0, spread) => { const a = ang0 + (q() - 0.5) * spread, d = minR + q() * (maxR - minR); return { x: C.x + Math.cos(a) * d, y: C.y + Math.sin(a) * d }; };
    for (let i = 0; i < 70; i++) { const p = inCave(80, C.R - 40, 0, 7); const pts = []; for (let k = 0; k < 8; k++) pts.push(0.7 + q() * 0.4); S.decor.push({ ...p, s: 8 + q() * 22, kind: 'rock', pts }); }
    C.glows = []; for (let i = 0; i < 26; i++) C.glows.push({ ...inCave(60, C.R - 30, 0, 7), c: `hsl(${(170 + q() * 140) | 0},90%,65%)`, s: 4 + q() * 7 });
    const rich = S.det.resources.filter((k) => k !== 'relic').concat(['crystal', 'gold', diff >= 3 ? 'voidcrystal' : 'crystal', diff >= 4 ? 'darkmatter' : 'gold']);
    for (let i = 0; i < 12; i++) S.nodes.push({ ...inCave(120, C.R - 60, 0, 7), res: rich[(q() * rich.length) | 0], amount: 3 + ((q() * 4) | 0), seed: q() * 1000, i: 900 + i });
    let hostile = S.det.aliens.find((a) => a.hostile && !a.sp);
    if (!hostile || hostile.rooted) hostile = window.Planets.makeSpecies(q, true, S.planet.type, { mobile: true });
    const minion = scaled(hostile, Math.min(5, diff + 1));
    for (let i = 0; i < 4 + diff * 2; i++) { const p = inCave(150, C.R - 80, -Math.PI / 2, 3.4); S.aliens.push({ ...p, vx: 0, vy: 0, sp: minion, hostile: true, hp: minion.hp, wander: 0, dir: q() * 6.28, spit: 1 + q() * 2, talked: false, hurt: 0, phase: q() * 6, atkT: 0, faceX: 40, faceY: 0, angry: true }); }
    if (!P.data.cavesCleared[S.planet.id]) {
      const base = window.Planets.makeSpecies(mulberry32(S.det.cave.seed), true, S.planet.type, { mobile: true });
      const sp = Object.assign({}, scaled(base, Math.min(5, diff + 1)));
      sp.size = sp.size * 2.3; sp.hp = Math.round(Math.max(4, base.hp) * (12 + diff * 7)); sp.speed = Math.min(200, sp.speed * 0.85); sp.ranged = true; sp.shot = sp.shot || 'shard';
      sp.melee = (sp.melee || 1.4) * 1.6; sp.dmgMult = (sp.dmgMult || 1) * 1.3; sp.kindLabel = `Lord of the ${site.name}`; sp.name = sp.kindLabel; sp.threat = 5;
      const boss = { x: C.x, y: C.y - C.R + 200, vx: 0, vy: 0, sp, hostile: true, hp: sp.hp, maxHp: sp.hp, wander: 0, dir: 0, spit: 2, talked: false, hurt: 0, phase: 0, atkT: 0, faceX: 0, faceY: 40, angry: true, boss: true, scale: 2.3, ringT: 3, home: { x: C.x, y: C.y - 200 } };
      S.aliens.push(boss); C.boss = boss;
    }
    S.cave = C; pl.x = C.entry.x; pl.y = C.entry.y - 40; pl.vx = pl.vy = 0;
    S.dialog = { who: `🕳 The ${site.name}`, text: C.boss ? `Something huge stirs in the dark. ${'☠'.repeat(diff)} Slay its lord and claim the hoard.` : 'The lord of this cave is dead, but its spawn remain. The walls still glitter with ore.', t: 5, gold: !!C.boss };
    Sfx.play('descend');
  }
  function exitCave() {
    const s = S.saved, site = s.caveSite;
    Object.assign(S, { aliens: s.aliens, nodes: s.nodes, decor: s.decor, feat: s.feat, ship: s.ship, ruins: s.ruins, wormhole: s.wormhole, raid: s.raid, city: s.city, corpses: s.corpses, caveSite: site, cave: null, saved: null, spits: [], shots: [] });
    S.pilot.x = site.x; S.pilot.y = site.y + 60; S.pilot.vx = S.pilot.vy = 0;
    S.dialog = { who: 'Back in the open air', text: P.data.cavesCleared[S.planet.id] ? 'The cave is quiet now.' : 'The thing in the dark is still waiting.', t: 3 };
  }
  function updateCave(dt) {
    const C = S.cave; if (!C) return;
    const pl = S.pilot, clamp = (o, pad) => { const dx = o.x - C.x, dy = o.y - C.y, d = Math.hypot(dx, dy), m = C.R - pad; if (d > m) { o.x = C.x + dx / d * m; o.y = C.y + dy / d * m; } };
    clamp(pl, 30); for (const a of S.aliens) clamp(a, 40);
    const b = C.boss;
    if (b && b.hp > 0) {
      if (!b.enraged && b.hp < b.maxHp * 0.5) {
        b.enraged = true; b.sp = Object.assign({}, b.sp, { speed: b.sp.speed * 1.35 });
        float(b.x, b.y - 140, 'ENRAGED!', '#ff5a4a'); Sfx.play('alarm');
        for (let i = 0; i < 2 + C.diff; i++) { const m = S.aliens.find((a) => !a.boss); if (m) S.aliens.push(Object.assign({}, m, { x: b.x + (Math.random() - 0.5) * 200, y: b.y + 60, hp: m.sp.hp, hurt: 0 })); }
      }
      b.ringT -= dt;
      if (b.ringT <= 0 && Math.hypot(pl.x - b.x, pl.y - b.y) < 900) {
        b.ringT = b.enraged ? 2.1 : 3.4; const n = 10 + C.diff * 2, off = Math.random() * 6.28;
        for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2; S.spits.push({ x: b.x, y: b.y - 40, vx: Math.cos(a) * 260, vy: Math.sin(a) * 260, life: 2.6, dmg: 12 * (b.sp.dmgMult || 1), kind: b.sp.shot, look: b.sp.look }); }
        Sfx.play('enemyShot', b); b.atkT = 0.6;
      }
    }
    if (C.chest && !C.opened && Math.hypot(pl.x - C.chest.x, pl.y - C.chest.y) < 80 && (ctxRef.taps.has('e'))) openChest();
  }
  function caveBossDown(a) {
    const C = S.cave; C.chest = { x: a.x, y: a.y }; C.boss = null;
    P.data.cavesCleared[S.planet.id] = true;
    const xp = window.Pilot ? Pilot.gain(100 + C.diff * 80, `Slew the lord of the ${C.name}`, S.planet) : 0;
    S.dialog = { who: '🏆 Cave boss slain!', text: `The lord of the ${C.name} is dead. Its hoard lies where it fell.`, gift: xp ? `+${xp} XP` : '', t: 6, gold: true };
    Sfx.play('bigBoom', a); P.save();
  }
  function openChest() {
    const C = S.cave, d = C.diff; C.opened = true;
    const r = mulberry32(S.det.cave.seed ^ 0xc4e5), parts = [];
    const cr = 500 * d + ((r() * 600) | 0); P.data.credits += cr; parts.push(`${cr.toLocaleString()} cr`);
    const rare = ['platinum', 'diamonds', 'voidcrystal', 'gravshard', 'darkmatter'][Math.min(4, d - 1 + ((r() * 2) | 0))], n = 2 + ((r() * 3) | 0);
    const got = P.addPack(rare, n); if (got) parts.push(`${got} ${RESOURCES[rare].name}`); if (got < n) S.nodes.push({ x: C.chest.x + 40, y: C.chest.y, res: rare, amount: n - got, seed: 1, dropped: true });
    const SP = window.Planets.SPECIALS, pool = Object.keys(SP).filter((k) => SP[k].from !== 'city' && !P.data.owned[k]);
    if (pool.length && r() < 0.55 + d * 0.06) { const k = pool[(r() * pool.length) | 0]; P.data.owned[k] = true; parts.push(`★ ${SP[k].name}`); }
    if (window.Relics && r() < 0.3 + d * 0.08) { const x = Relics.add(Relics.roll(Math.min(5, d + 1), (r() * 1e9) | 0)); parts.push(`${Relics.rarityOf(x).name} artifact: ${x.name}`); }
    S.pilot.maxHp = P.pilotMaxHp(); P.save(); Sfx.play('coins');
    S.dialog = { who: '💰 The hoard', text: parts.join(' · '), gift: 'New gear goes to Hold & Gear.', t: 9, gold: true };
    float(C.chest.x, C.chest.y - 60, 'Hoard claimed!', '#ffd24a');
  }
  function drawCaveWorld(ctx, sx, sy, z, W, H) {
    const C = S.cave, X = sx(C.x), Y = sy(C.y);
    ctx.save(); ctx.fillStyle = '#040306'; ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.arc(X, Y, C.R * z, 0, Math.PI * 2, true); ctx.fill('evenodd');
    ctx.strokeStyle = '#3a3240'; ctx.lineWidth = 26 * z; ctx.beginPath(); ctx.arc(X, Y, (C.R + 6) * z, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    const e = C.entry, ex = sx(e.x), ey = sy(e.y); // exit: a shaft of daylight
    const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, 90 * z); g.addColorStop(0, 'rgba(255,240,200,0.45)'); g.addColorStop(1, 'rgba(255,240,200,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ex, ey, 90 * z, 0, Math.PI * 2); ctx.fill();
    if (C.chest) { const cx2 = sx(C.chest.x), cy2 = sy(C.chest.y); ctx.fillStyle = '#6a4220'; ctx.fillRect(cx2 - 22 * z, cy2 - 26 * z, 44 * z, 26 * z); ctx.fillStyle = C.opened ? '#2a1a0a' : '#8a5a2a'; ctx.fillRect(cx2 - 24 * z, cy2 - (C.opened ? 40 : 34) * z, 48 * z, 10 * z); ctx.fillStyle = '#ffd24a'; ctx.fillRect(cx2 - 4 * z, cy2 - 22 * z, 8 * z, 8 * z); }
  }
  function drawCaveDark(ctx, sx, sy, z, W, H) {
    const C = S.cave, pl = S.pilot, X = sx(pl.x), Y = sy(pl.y) - 30 * z, r = 340 * z;
    const g = ctx.createRadialGradient(X, Y, r * 0.35, X, Y, r); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(2,1,6,0.9)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    for (const o of C.glows) { const gx = sx(o.x), gy = sy(o.y); if (gx < -40 || gy < -40 || gx > W + 40 || gy > H + 40) continue; const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, o.s * 6 * z); gg.addColorStop(0, o.c); gg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = 0.55 + 0.25 * Math.sin(S.time * 2 + o.s); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, o.s * 6 * z, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.fillRect(gx - 1.5, gy - 1.5, 3, 3); }
    const b = C.boss;
    if (b && b.hp > 0) { // boss health bar
      const w = Math.min(520, W * 0.6), bx = W / 2 - w / 2, by = 22;
      ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(bx - 4, by - 4, w + 8, 30);
      ctx.fillStyle = '#3a0a0a'; ctx.fillRect(bx, by + 8, w, 10); ctx.fillStyle = b.enraged ? '#ff3a2a' : '#c4302a'; ctx.fillRect(bx, by + 8, w * Math.max(0, b.hp / b.maxHp), 10);
      ctx.font = '700 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd0c0'; ctx.fillText(`☠ ${b.sp.kindLabel}${b.enraged ? ' — ENRAGED' : ''}`, W / 2, by + 5);
    }
  }

  function float(x, y, text, color) { S.floats.push({ x, y, text, color: color || '#fff', t: 0 }); }

  function leave(dead, viaWormhole) {
    if (S.over) return; S.over = true; closePanel();
    const g = Object.entries(S.gathered).filter(([, n]) => n > 0);
    let msg;
    if (dead) {
      const lost = P.packUsed(); P.data.pack = {};
      const fee = Math.min(100, P.data.credits); P.data.credits -= fee;
      msg = `You blacked out! A rescue drone dragged you back to the ship. ${lost ? `Your pack (${lost} items) was lost. ` : ''}Rescue fee: ${fee} cr.`;
      if (S.loot) msg += ` The ${S.loot.name} was left behind in the ruins.`;
    } else {
      msg = g.length ? 'Back aboard. Gathered: ' + g.map(([k, n]) => `${n} ${RESOURCES[k].name}`).join(', ') + '.' : 'Back aboard your ship.';
      if (P.packUsed()) { P.loadPack(); if (P.packUsed()) msg += ` Ship hold is full — ${P.packUsed()} items stay in your pack.`; else msg += ' Pack unloaded into the hold.'; }
      if (S.raid) msg += S.raid.done ? (Missions.finish(S.raid.m), ' Raid complete!') : S.raid.cleared ? ' The vault is still sealed.' : ` The outpost still has ${S.raid.left} defenders.`;
      if (S.inv) {
        if (S.inv.done) { Missions.finish(S.inv.mission, S.inv.side); msg += ' Mission complete!'; }
        else msg += ' The battle still rages below.';
      }
      if (S.loot) {
        const note = P.claimLoot(S.loot, S.planet);
        msg += ` Recovered from the ruins: ${S.loot.name}!` + (S.loot.kind === 'artifact' || S.loot.kind === 'trophy' ? ` (worth ~${S.loot.value.toLocaleString()} cr)` : ' Check Hold & Gear.') + note;
      }
    }
    P.save();
    if (viaWormhole) { ctxRef.onWormhole(msg.replace('Back aboard your ship.', '').replace('Back aboard.', '')); return; }
    ctxRef.onReturn(msg);
  }

  // ---------------- update ----------------
  function nearest(list, x, y, maxD, filter) {
    let best = null, bd = maxD;
    for (const o of list) { if (filter && !filter(o)) continue; const d = Math.hypot(o.x - x, o.y - y); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  function update(dt, view) {
    if (!S || S.over) return;
    S.time += dt;
    if (S.panel) return; // talking to a trainer / elder
    updateRaid(dt);
    updateFeatures(dt);
    Sfx.setListener(S.pilot.x, S.pilot.y);
    updatePet(dt);
    const keys = ctxRef.keys, pl = S.pilot;

    // movement
    let mx = 0, my = 0;
    if (keys.has('a') || keys.has('arrowleft')) mx--;
    if (keys.has('d') || keys.has('arrowright')) mx++;
    if (keys.has('w') || keys.has('arrowup')) my--;
    if (keys.has('s') || keys.has('arrowdown')) my++;
    const ml = Math.hypot(mx, my) || 1;
    const speed = P.pilotSpeed() * (S.missing.includes('gravboots') ? 0.55 : 1);
    let vx = (mx / ml) * speed, vy = (my / ml) * speed;
    if (S.planet.type === 7 && !P.has('cleats')) { const k = Math.min(1, dt * 2.4); pl.vx += (vx - pl.vx) * k; pl.vy += (vy - pl.vy) * k; vx = pl.vx; vy = pl.vy; } // ice: you slide
    const nx = Math.max(30, Math.min(SIZE - 30, pl.x + vx * dt)), ny = Math.max(30, Math.min(SIZE - 30, pl.y + vy * dt));
    const blocked = (x, y) => S.feat.chasms.some((o) => inEllipse(o, x, y, 8));
    if (!blocked(nx, pl.y)) pl.x = nx; else pl.vx = 0;
    if (!blocked(pl.x, ny)) pl.y = ny; else pl.vy = 0;
    pl.moving = mx !== 0 || my !== 0;
    updateCave(dt);

    // aim + shoot
    const aimX = view.toWorldX(mouse.x), aimY = view.toWorldY(mouse.y);
    pl.face = aimX < pl.x ? -1 : 1;
    { const dx = aimX - pl.x, dy = aimY - (pl.y - 47); pl.aimR = Math.atan2(dy, Math.abs(dx) || 1); } // aim angle in a right-facing frame (crew.js)
    pl.cd -= dt; pl.shootT -= dt;
    if ((mouse.down || keys.has(' ')) && pl.cd <= 0) {
      const w0 = P.weapon(), split = P.mod('splitter') > 0; // station Upgrade Center mods
      const w = Object.assign({}, w0, { pellets: w0.pellets + (split ? 1 : 0), spread: w0.spread || (split ? 0.18 : 0), pierce: w0.pierce || P.mod('phase') > 0 });
      pl.cd = w.cooldown / (1 + 0.1 * P.mod('chamber')); pl.shootT = 0.25;
      Sfx.play(w.splash ? 'lob' : w.pellets > 1 ? 'shotgun' : w.pierce && w.damage >= 6 ? 'sniper' : 'pew');
      const base = Math.atan2(aimY - (pl.y - 47), aimX - pl.x);
      for (let i = 0; i < w.pellets; i++) {
        const a = base + (w.pellets > 1 ? (i / (w.pellets - 1) - 0.5) * w.spread : 0);
        const jitter = w.spread && w.pellets === 1 ? (Math.random() - 0.5) * w.spread : 0;
        S.shots.push({ x: pl.x + pl.face * 4 + Math.cos(base) * 34, y: pl.y - 47 + Math.sin(base) * 34, vx: Math.cos(a + jitter) * w.speed, vy: Math.sin(a + jitter) * w.speed, life: 0.9, dmg: w.damage * (window.Relics ? Relics.mult('pilotDmg') : 1) * (1 + 0.15 * P.skill('marksman')) * (1 + 0.12 * P.mod('tuning')),
          pierce: w.pierce, splash: w.splash, color: w.color, hit: w.pierce ? new Set() : null });
      }
    }

    // interact (E): board ship / talk / harvest (hold)
    const eDown = keys.has('e'), ePressed = (eDown && !S.prevE) || ctxRef.taps.has('e'); S.prevE = eDown;
    const nearShip = Math.hypot(pl.x - S.ship.x, pl.y - S.ship.y) < 95;
    const friend = nearest(S.aliens, pl.x, pl.y, 75, (a) => !a.hostile && a.side !== 'invader');
    const node = nearest(S.nodes, pl.x, pl.y, 60);
    if (ePressed && nearShip) { leave(false); return; }
    const nearRuins = S.ruins && !S.ruins.done && Math.hypot(pl.x - S.ruins.x, pl.y - S.ruins.y) < 90;
    const nearVault = S.raid && !S.raid.done && Math.hypot(pl.x - S.raid.vault.x, pl.y - S.raid.vault.y) < 95;
    if (eDown && nearVault && S.raid.cleared) { S.raid.vault.progress += dt / 3; Sfx.play('dig', S.raid.vault); if (S.raid.vault.progress >= 1) crackVault(); }
    else if (S.raid && !S.raid.done) S.raid.vault.progress = Math.max(0, S.raid.vault.progress - dt * 0.3);
    const nearHole = S.wormhole && Math.hypot(pl.x - S.wormhole.x, pl.y - S.wormhole.y) < 85;
    if (eDown && nearHole) {
      S.wormhole.progress += dt / 2;
      if (S.wormhole.progress >= 1) { leave(false, true); return; }
    } else if (S.wormhole) S.wormhole.progress = Math.max(0, S.wormhole.progress - dt);
    if (eDown && nearRuins) {
      S.ruins.progress += dt / 3.5;
      if (S.ruins.progress >= 1) {
        S.ruins.done = true;
        S.loot = Planets.rollLoot(S.det);
        S.dialog = { who: S.loot.unique ? '★ ONE OF A KIND ★' : 'Ancient cache uncovered', text: S.loot.name + ' — ' + S.loot.desc,
          gift: 'Get it back to your ship to keep it!', t: 7, gold: true };
      }
    } else if (S.ruins && !S.ruins.done) S.ruins.progress = Math.max(0, S.ruins.progress - dt * 0.2);
    if (ePressed && S.caveSite && !nearShip && Math.hypot(pl.x - S.caveSite.x, pl.y - S.caveSite.y) < 100) { enterCave(); return; }
    if (ePressed && S.cave && Math.hypot(pl.x - S.cave.entry.x, pl.y - S.cave.entry.y) < 100) { exitCave(); return; }
    const nearTreasure = S.treasure && Math.hypot(pl.x - S.treasure.x, pl.y - S.treasure.y) < 90;
    if (eDown && nearTreasure) { S.treasure.progress += dt / 2.5; Sfx.play('dig', S.treasure); if (S.treasure.progress >= 1) digTreasure(); }
    else if (S.treasure) S.treasure.progress = Math.max(0, S.treasure.progress - dt * 0.4);
    const npcNear = S.aliens.find((a) => a.npc && Math.hypot(pl.x - a.x, pl.y - a.y) < 80);
    if (ePressed && npcNear) { openPanel(npcNear.npc); return; }
    if (ePressed && friend) talk(friend);
    if (eDown && node && !nearShip && !friend && !nearRuins && !nearVault && !nearTreasure) {
      if (!node.dropped && !P.canHarvest(node.res)) { if (ePressed) float(node.x, node.y - 30, RESOURCES[node.res].tool === 'lance' ? 'Needs a Thermal Lance' : 'Needs a Mining Drill', '#ff9a7a'); }
      else {
        const drillRes = RESOURCES[node.res].tool === 'drill' || RESOURCES[node.res].tool === 'lance';
        const time = (node.dropped ? 0.25 : drillRes ? (P.drillLevel() >= 3 ? 0.22 : P.drillLevel() >= 2 ? 0.4 : 1.2) : 0.7) / (1 + 0.25 * P.skill('prospector')) * (S.pet && S.pet.kind === 'pup' ? 0.7 : 1) / (window.Relics ? Relics.mult('harvest') : 1); // Robo-Pup digs with you; artifacts too
        S.harvest += dt / time; Sfx.play('dig', node);
        if (S.harvest >= 1) {
          S.harvest = 0;
          if (P.addPack(node.res, 1)) {
            node.amount--; S.gathered[node.res] = (S.gathered[node.res] || 0) + 1; Sfx.play('harvest');
            if (node.i != null) recordMined(node);
            if (S.pet) S.pet.act = Math.max(S.pet.act, 0.35);
            if (S.pet && S.pet.kind === 'comet' && Math.random() < 0.2 && P.addPack(node.res, 1)) { S.gathered[node.res]++; float(S.pet.x, S.pet.y - 40, '+1 Comet found more!', '#ffd24a'); S.pet.act = 1; }
            float(node.x, node.y - 30, '+1 ' + RESOURCES[node.res].name, RESOURCES[node.res].color);
            if (node.amount <= 0) S.nodes.splice(S.nodes.indexOf(node), 1);
          } else float(pl.x, pl.y - 60, 'Pack full! Walk to your ship and press C to load it', '#ff9a7a');
        }
      }
    } else S.harvest = 0;

    // what the astronaut can see gets logged in the planet database
    for (const a of S.aliens) {
      if (S.seen.has(a.sp.name) || Math.hypot(a.x - pl.x, a.y - pl.y) > 480) continue;
      S.seen.add(a.sp.name);
      const disp = a.side ? (a.side === 'invader' ? 'hostile' : 'friendly') : null; // in a battle, who's who is obvious
      if (P.seeSpecies(S.planet, a.sp.name, disp)) float(a.x, a.y - 50, 'New lifeform: ' + a.sp.name + (a.sp.kindLabel ? ` (${a.sp.kindLabel})` : ''), '#9ff');
    }
    for (const n of S.nodes) {
      if (S.seenRes.has(n.res) || Math.hypot(n.x - pl.x, n.y - pl.y) > 450) continue;
      S.seenRes.add(n.res); P.seeResource(S.planet, n.res);
    }
    if (S.wormhole && !S.holeSeen && Math.hypot(S.wormhole.x - pl.x, S.wormhole.y - pl.y) < 650) {
      S.holeSeen = true; P.seeWormhole(S.planet);
      float(S.wormhole.x, S.wormhole.y - 90, S.wormhole.link ? `Wormhole → ${S.wormhole.link.to.name}` : 'A wormhole! Where does it lead?', '#c49bff');
    }
    if (S.ruins && !S.ruinsSeen && Math.hypot(S.ruins.x - pl.x, S.ruins.y - pl.y) < 600) {
      S.ruinsSeen = true; P.seeRuins(S.planet); float(S.ruins.x, S.ruins.y - 80, 'Ancient ruins discovered!', '#e0b0ff');
    }
    S.harvestNode = eDown ? node : null;

    // hazards
    if (P.skill('medic') && pl.hp > 0) pl.hp = Math.min(pl.maxHp, pl.hp + 1.5 * P.skill('medic') * dt);
    if (S.missing.length) {
      pl.hp -= 5 * S.missing.length * dt * (1 - 0.25 * P.skill('survival'));
      pl.hitT = Math.max(pl.hitT, 0.05);
    }

    // shots vs aliens
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      let hit = false;
      const damage = (a, dmg) => {
        Sfx.play('alienHit', a);
        a.hp -= dmg; a.hurt = 0.15; a.killedByPilot = true;
        if (!a.hostile) { a.hostile = true; a.angry = true; float(a.x, a.y - 40, 'Angered!', '#ff7a6a'); }
      };
      for (const a of S.aliens) {
        if (s.hit && s.hit.has(a)) continue;
        if (isAlly(a)) continue;
        if (Math.hypot(a.x - s.x, a.y - (a.boss ? 60 : 10) - s.y) < a.sp.size + 6) {
          if (s.splash) {
            for (const b of S.aliens) if (!isAlly(b) && Math.hypot(b.x - s.x, b.y - s.y) < s.splash) damage(b, s.dmg);
            S.booms = S.booms || []; S.booms.push({ x: s.x, y: s.y, t: 0, r: s.splash });
          } else damage(a, s.dmg);
          if (s.hit) s.hit.add(a); else { hit = true; break; }
        }
      }
      if (hit || s.life <= 0) S.shots.splice(i, 1);
    }
    for (let i = S.aliens.length - 1; i >= 0; i--) {
      const a = S.aliens[i];
      if (a.hp <= 0) {
        S.aliens.splice(i, 1); Sfx.play('alienDie', a);
        S.corpses.push({ x: a.x, y: a.y, sp: a.sp, faceX: a.faceX, faceY: a.faceY, flip: a.flip, dir4: a.dir4, t: 0 });
        if (a.sp.hostile || a.angry) S.nodes.push({ x: a.x, y: a.y, res: 'hide', amount: 1 + (Math.random() < 0.4 ? 1 : 0), seed: Math.random() * 1000 });
        const foe = a.sp.hostile || (S.inv && a.side && a.side !== S.inv.side);
        const xp = a.killedByPilot && foe && window.Pilot ? Pilot.gain(6 + 2 * a.sp.hp, `Defeated a ${a.sp.kindLabel || 'creature'}`, S.planet) : 0;
        float(a.x, a.y - 30, xp ? `Defeated  +${xp} XP` : 'Defeated', '#ffd');
        if (!a.sp.hostile && a.killedByPilot && !(S.inv && S.inv.side === 'invader' && a.side === 'native')) P.adjustKarma(-6, `Killed a peaceful ${a.sp.name}`);
        if (a.boss && S.cave) caveBossDown(a);
        if (a.sp.sentinel && Math.random() < 0.5) S.nodes.push({ x: a.x, y: a.y, res: 'relic', amount: 1, seed: Math.random() * 1000 });
      }
    }

    // aliens
    for (const a of S.aliens) {
      a.atkT = Math.max(0, (a.atkT || 0) - dt); a.meleeCd = (a.meleeCd || 0) - dt;
      if (a.side) { a.hurt -= dt; a.phase += dt * 8; battleAI(a, dt); continue; }
      a.hurt -= dt; a.phase += dt * (a.hostile ? 9 : 4);
      const dx = pl.x - a.x, dy = pl.y - a.y, d = Math.hypot(dx, dy) || 1;
      let vx = 0, vy = 0;
      // ambush sprouts: lie hidden as a harmless-looking lump, then erupt when you get close
      if (a.sp.ambush) {
        if (a.hostile && d < 130 && a.atkT <= 0 && a.meleeCd <= 0) {
          a.hidden = false; a.atkT = AlienLook.attackTime(a.sp.look); a.meleeCd = a.atkT + 1.2; a.struck = false;
          if (a.sp.hostile && !a.revealed && !a.garrison) { a.revealed = true; P.seeSpecies(S.planet, a.sp.name, 'hostile'); }
        }
        if (a.atkT > 0 && !a.struck && a.atkT < AlienLook.attackTime(a.sp.look) * 0.55) { // the strike lands mid-animation
          a.struck = true; if (d < 120) { pl.hp -= 22 * (a.sp.dmgMult || 1); pl.hitT = 0.25; float(pl.x, pl.y - 70, 'Ambushed!', '#ff7a6a'); }
        }
        if (a.atkT <= 0 && !a.hidden && d > 200) a.hidden = true;
        a.faceX = dx; a.faceY = dy; a.moving = false;
        continue;
      }
      if (a.garrison && !a.angry && S.raid && Math.hypot(pl.x - S.raid.x, pl.y - S.raid.y) < S.raid.r + 300) a.angry = true; // the whole outpost wakes up when you get close
      const T = THREAT[a.sp.threat || 1];
      // start / stop chasing: low threat only bothers you up close, high threat comes from far away and never lets go
      if (a.hostile && !a.chasing && d < (a.angry ? 700 : T.aggro) * (S.pet && S.pet.kind === 'vix' && !a.angry ? 0.75 : 1)) {
        a.chasing = true;
        if (S.pet && S.pet.kind === 'vix' && S.pet.act <= 0) { S.pet.act = 0.8; Sfx.play('bark'); float(S.pet.x, S.pet.y - 40, 'Yip! Hostile!', '#ffb84a'); }
        if (T.pack) for (const o of S.aliens) if (o !== a && o.hostile && !o.chasing && o.sp.name === a.sp.name && Math.hypot(o.x - a.x, o.y - a.y) < 700) o.chasing = true;
      }
      if (a.chasing && (!a.hostile || d > (a.angry ? 900 : T.give))) a.chasing = false;
      const leashed = a.home && !T.hunt && Math.hypot(a.x - a.home.x, a.y - a.home.y) > 450;
      if (leashed && d > 200) { const hx = a.home.x - a.x, hy = a.home.y - a.y, hd = Math.hypot(hx, hy) || 1; vx = (hx / hd) * a.sp.speed; vy = (hy / hd) * a.sp.speed; }
      else if (a.hostile && a.chasing) {
        if (a.sp.hostile && !a.revealed && !a.garrison) { a.revealed = true; P.seeSpecies(S.planet, a.sp.name, 'hostile'); }
        const sp = a.sp.speed * (a.angry ? 1.4 : 1) * (T.hunt && d > 350 ? 1.12 : 1); // hunters sprint to close the gap
        if (!(a.sp.ranged && d < 260) && a.atkT <= 0) { vx = (dx / d) * sp; vy = (dy / d) * sp; }
        if (d < a.sp.size + 16) {
          pl.hp -= 20 * (a.sp.melee || 1) * dt; pl.hitT = 0.15;
          if (a.meleeCd <= 0 && a.sp.look) { a.atkT = AlienLook.attackTime(a.sp.look); a.meleeCd = a.atkT + 0.4; }
        }
        a.spit -= dt;
        const tl = (a.sp.threat || 1) - 1;
        if (a.sp.ranged && d < 460 + tl * 60 && a.spit <= 0) {
          a.spit = (1.6 + Math.random()) * T.fire;
          if (a.sp.look) a.atkT = Math.min(0.6, AlienLook.attackTime(a.sp.look));
          const ss = 300 * (1 + 0.1 * tl);
          Sfx.play('alienSpit', a);
          S.spits.push({ x: a.x, y: a.y - 18, vx: (dx / d) * ss, vy: (dy / d) * ss, life: 2, dmg: 12 * (a.sp.dmgMult || 1), kind: a.sp.shot, spore: a.sp.look && a.sp.look.spore, look: a.sp.look });
        }
        a.faceX = dx; a.faceY = dy;
      } else {
        a.wander -= dt;
        if (a.wander <= 0) { a.wander = 1 + Math.random() * 3; a.dir = Math.random() * 6.28; a.idle = Math.random() < 0.4; }
        if (!a.idle) { vx = Math.cos(a.dir) * a.sp.speed * 0.5; vy = Math.sin(a.dir) * a.sp.speed * 0.5; }
        if (!a.hostile && d < 140) { a.faceX = dx; a.faceY = dy; } // friendly ones turn to look at you
      }
      if (a.citizen && a.home && !a.stay && Math.hypot(a.x - a.home.x, a.y - a.home.y) > 280) { const hx = a.home.x - a.x, hy = a.home.y - a.y, hd = Math.hypot(hx, hy) || 1; vx = hx / hd * a.sp.speed * 0.5; vy = hy / hd * a.sp.speed * 0.5; }
      if (a.sp.rooted || a.stay) { vx = 0; vy = 0; }
      if (vx || vy) { a.faceX = vx; a.faceY = vy; }
      a.x = Math.max(30, Math.min(SIZE - 30, a.x + vx * dt));
      a.y = Math.max(30, Math.min(SIZE - 30, a.y + vy * dt));
      a.moving = vx || vy;
    }
    for (let i = S.spits.length - 1; i >= 0; i--) {
      const s = S.spits[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
      if (s.hurtsPilot !== false && Math.hypot(s.x - pl.x, s.y - (pl.y - 32)) < 24) { pl.hp -= s.dmg || 12; pl.hitT = 0.2; s.life = 0; }
      if (s.side) for (const b of S.aliens) {
        if (b.side && b.side !== s.side && Math.hypot(b.x - s.x, b.y - 10 - s.y) < b.sp.size + 4) { b.hp -= 1; b.hurt = 0.12; s.life = 0; break; }
      }
      if (s.life <= 0) S.spits.splice(i, 1);
    }

    if (S.inv && !S.inv.done) {
      const enemySide = S.inv.side === 'native' ? 'invader' : 'native';
      S.inv.left = S.aliens.filter((a) => a.side === enemySide).length;
      if (S.inv.left === 0) {
        S.inv.done = true;
        const m = S.inv.mission;
        S.dialog = S.inv.side === 'native'
          ? { who: 'Victory!', text: `The ${m.invaders.name} are beaten back. The ${m.natives.name} cheer for you. Return to your ship to collect your reward.`, t: 7, gold: true }
          : { who: 'The village has fallen', text: `The ${m.invaders.name} claim ${S.planet.name}. Return to your ship to collect your pay.`, t: 7, gold: true };
      }
    }
    for (const c of S.corpses) c.t += dt;
    if (S.booms) for (let i = S.booms.length - 1; i >= 0; i--) { S.booms[i].t += dt; if (S.booms[i].t > 0.35) S.booms.splice(i, 1); }
    pl.hitT -= dt;
    for (let i = S.floats.length - 1; i >= 0; i--) { S.floats[i].t += dt; if (S.floats[i].t > 1.4) S.floats.splice(i, 1); }
    if (S.dialog && (S.dialog.t -= dt) <= 0) S.dialog = null;
    if (pl.hp <= 0) leave(true);
  }

  function isAlly(a) {
    if (!S.inv || !a.side) return false;
    return (a.side === 'native' && S.inv.side === 'native' && !a.angry) || (a.side === 'invader' && S.inv.side === 'invader');
  }

  // natives vs invaders: each fights the nearest enemy (including you, if you're on the other side)
  function battleAI(a, dt) {
    const pl = S.pilot;
    let tx = null, ty = null, td = Infinity, tAlien = null;
    for (const b of S.aliens) {
      if (!b.side || b.side === a.side) continue;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < td) { td = d; tx = b.x; ty = b.y; tAlien = b; }
    }
    const hostileToMe = a.hostile || a.angry;
    const dp = Math.hypot(pl.x - a.x, pl.y - a.y);
    if (hostileToMe && dp < td) { td = dp; tx = pl.x; ty = pl.y; tAlien = null; }
    if (!S.seen.has(a.sp.name) && dp < 480) {
      S.seen.add(a.sp.name);
      P.seeSpecies(S.planet, a.sp.name, a.side === 'invader' ? 'hostile' : 'friendly');
      float(a.x, a.y - 50, 'New lifeform: ' + a.sp.name + (a.sp.kindLabel ? ` (${a.sp.kindLabel})` : ''), '#9ff');
    }
    let vx = 0, vy = 0;
    const speed = a.sp.rooted ? 0 : (a.sp.speed || 80) * (a.side === 'native' ? 1.6 : 1);
    if (tx !== null && td < 650) {
      const dx = tx - a.x, dy = ty - a.y, d = td || 1;
      const keep = a.sp.ranged ? 200 : 0;
      if (d > keep + a.sp.size + 10) { vx = (dx / d) * speed; vy = (dy / d) * speed; }
      a.faceX = dx; a.faceY = dy;
      // melee
      if (d < a.sp.size + 18) {
        if (tAlien) { tAlien.hp -= 1.2 * (a.sp.melee || 1) * dt; tAlien.hurt = 0.1; } else { pl.hp -= 18 * (a.sp.melee || 1) * dt; pl.hitT = 0.15; }
        if (a.meleeCd <= 0 && a.sp.look) { a.atkT = AlienLook.attackTime(a.sp.look); a.meleeCd = a.atkT + 0.4; }
      }
      a.spit -= dt;
      if (a.sp.ranged && d < 460 && a.spit <= 0) {
        a.spit = 1.3 + Math.random();
        if (a.sp.look) a.atkT = Math.min(0.6, AlienLook.attackTime(a.sp.look));
        S.spits.push({ x: a.x, y: a.y - 18, vx: (dx / d) * 320, vy: (dy / d) * 320, life: 1.8, side: a.side, hurtsPilot: hostileToMe, kind: a.sp.shot, spore: a.sp.look && a.sp.look.spore, look: a.sp.look });
      }
    } else if (a.side === 'invader' && S.inv) {
      const v = S.inv.village, dx = v.x - a.x, dy = v.y - a.y, d = Math.hypot(dx, dy) || 1;
      if (d > 60) { vx = (dx / d) * speed * 0.7; vy = (dy / d) * speed * 0.7; }
    } else if (a.home) {
      const dx = a.home.x - a.x, dy = a.home.y - a.y, d = Math.hypot(dx, dy) || 1;
      if (d > 140) { vx = (dx / d) * speed * 0.5; vy = (dy / d) * speed * 0.5; }
    }
    a.x = Math.max(30, Math.min(SIZE - 30, a.x + vx * dt));
    a.y = Math.max(30, Math.min(SIZE - 30, a.y + vy * dt));
    a.moving = vx || vy;
  }

  function notify(ev) { if (S) S.floats.push({ x: S.pilot.x, y: S.pilot.y - 80, text: ev.text, color: ev.color || '#fff', t: -0.2 }); }

  function talk(a) {
    const prev = (P.knowledge(S.planet.id) || { species: {} }).species || {};
    if (prev[a.sp.name] !== 'friendly' && !a.side) P.adjustKarma(1, `Made peaceful contact with the ${a.sp.name}`);
    P.seeSpecies(S.planet, a.sp.name, 'friendly');
    let gift = '';
    if (!a.talked) {
      a.talked = true;
      if (Math.random() < 0.5) { const c = 40 + ((Math.random() * 80) | 0); P.data.credits += c; gift = `(+${c} credits)`; }
      else {
        const k = S.det.resources[(Math.random() * S.det.resources.length) | 0];
        const n = P.addPack(k, 2);
        if (n) { S.gathered[k] = (S.gathered[k] || 0); gift = `(+${n} ${RESOURCES[k].name})`; } else gift = '(your pack is full)';
      }
      P.save();
    }
    const line = a.citizen ? CITY_LINES[(Math.random() * CITY_LINES.length) | 0] : a.talked && !gift ? 'We have nothing more to give, friend. Safe travels.' : FRIENDLY_LINES[(Math.random() * FRIENDLY_LINES.length) | 0];
    S.dialog = { who: a.sp.name, text: line, gift, t: 4 };
  }

  // ---------------- render ----------------
  function render(ctx, W, H, IMG) {
    if (!S) return;
    const t = S.planet.type, pal = S.cave ? CAVE_PAL : GROUND[t], pl = S.pilot;
    const zoom = Math.max(0.8, Math.min(1.3, Math.min(W, H) / 780));
    const camX = pl.x, camY = pl.y;
    const sx = (x) => (x - camX) * zoom + W / 2, sy = (y) => (y - camY) * zoom + H / 2;
    const view = { toWorldX: (x) => (x - W / 2) / zoom + camX, toWorldY: (y) => (y - H / 2) / zoom + camY };
    S.view = view;

    // off-map + ground
    ctx.fillStyle = '#05060d'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = pal[0];
    ctx.fillRect(sx(0), sy(0), SIZE * zoom, SIZE * zoom);
    // ground patches
    const tile = 260;
    for (let tx = Math.floor((camX - W / zoom / 2) / tile); tx <= Math.floor((camX + W / zoom / 2) / tile); tx++)
      for (let ty = Math.floor((camY - H / zoom / 2) / tile); ty <= Math.floor((camY + H / zoom / 2) / tile); ty++) {
        if (tx < 0 || ty < 0 || tx * tile >= SIZE || ty * tile >= SIZE) continue;
        const r = mulberry32(hash2(tx, ty, S.det.surfaceSeed));
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = r() < 0.5 ? pal[1] : pal[2];
          ctx.globalAlpha = 0.35 + r() * 0.3;
          ctx.beginPath();
          ctx.ellipse(sx(tx * tile + r() * tile), sy(ty * tile + r() * tile), (30 + r() * 90) * zoom, (16 + r() * 40) * zoom, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    ctx.globalAlpha = 1;
    // map edge
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 8 * zoom; ctx.strokeRect(sx(0), sy(0), SIZE * zoom, SIZE * zoom);

    const onScreen = (x, y, m) => { const X = sx(x), Y = sy(y); return X > -m && X < W + m && Y > -m && Y < H + m; };
    drawFeatures(ctx, sx, sy, zoom, W, H, onScreen);
    if (S.city && onScreen(S.city.x, S.city.y, S.city.R * zoom + 120)) drawCityGround(ctx, sx, sy, zoom);
    if (S.cave) drawCaveWorld(ctx, sx, sy, zoom, W, H);
    if (S.treasure && onScreen(S.treasure.x, S.treasure.y, 60)) drawTreasure(ctx, sx(S.treasure.x), sy(S.treasure.y), zoom);
    if (S.caveSite && onScreen(S.caveSite.x, S.caveSite.y, 160)) drawCaveMouth(ctx, sx(S.caveSite.x), sy(S.caveSite.y), zoom);

    // decor
    for (const d of S.decor) {
      if (!onScreen(d.x, d.y, 60)) continue;
      const X = sx(d.x), Y = sy(d.y), s = d.s * zoom;
      if (d.kind === 'rock' && (t === 9 || t === 15)) { // crystal shards
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y + s * 0.3, s * 0.8, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        for (let i = 0; i < 3; i++) {
          const w = s * (0.22 + d.pts[i] * 0.1), h = s * (0.8 + d.pts[i + 1] * 0.9), ox = (i - 1) * s * 0.35;
          ctx.fillStyle = i === 1 ? (t === 9 ? '#8ae8ff' : '#b8a0ff') : (t === 9 ? '#4aa8d8' : '#7a64c0');
          ctx.beginPath(); ctx.moveTo(X + ox - w, Y); ctx.lineTo(X + ox, Y - h); ctx.lineTo(X + ox + w, Y); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(X + ox - w * 0.3, Y - h * 0.2); ctx.lineTo(X + ox, Y - h); ctx.lineTo(X + ox, Y - h * 0.2); ctx.fill();
        }
      } else if (d.kind === 'rock' && t === 13 && d.pts[0] > 0.95) { // broken pillars
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y + 4, s * 0.6, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#b8a27a'; ctx.fillRect(X - s * 0.3, Y - s * 1.6 * d.pts[1], s * 0.6, s * 1.6 * d.pts[1]);
        ctx.fillStyle = '#d8c49a'; ctx.fillRect(X - s * 0.4, Y - s * 1.6 * d.pts[1] - 4 * zoom, s * 0.8, 5 * zoom);
      } else if (d.kind === 'rock' && t === 16 && d.pts[0] > 0.85) { // cargo crates
        ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(X - s * 0.5 + 4, Y - s * 0.4 + 4, s, s * 0.8);
        ctx.fillStyle = '#6a7480'; ctx.fillRect(X - s * 0.5, Y - s * 0.4, s, s * 0.8);
        ctx.strokeStyle = '#ffb84a'; ctx.lineWidth = 2 * zoom; ctx.strokeRect(X - s * 0.5, Y - s * 0.4, s, s * 0.8);
      } else if (d.kind === 'tuft' && (t === 8 || t === 14 || t === 12)) { // big leaves / fleshy fronds / glowcaps
        if (t === 12) { ctx.fillStyle = '#ff9af0'; ctx.globalAlpha = 0.8; ctx.beginPath(); ctx.ellipse(X, Y - s * 0.4, s * 0.35, s * 0.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillRect(X - 1.5 * zoom, Y - s * 0.4, 3 * zoom, s * 0.4); ctx.globalAlpha = 1; }
        else { ctx.fillStyle = t === 8 ? '#3a9a3a' : '#c03a5a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.ellipse(X + i * s * 0.3, Y - s * 0.35, s * 0.18, s * 0.45, i * 0.5, 0, Math.PI * 2); ctx.fill(); } }
      } else if (d.kind === 'rock') {
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(X + s * 0.2, Y + s * 0.5, s, s * 0.4, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pal[2];
        ctx.beginPath();
        d.pts.forEach((k, i) => { const a = (i / d.pts.length) * Math.PI * 2; const px = X + Math.cos(a) * s * k, py = Y + Math.sin(a) * s * k * 0.7; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.ellipse(X - s * 0.2, Y - s * 0.2, s * 0.4, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = pal[1]; ctx.lineWidth = 2 * zoom;
        ctx.beginPath();
        for (let i = -2; i <= 2; i++) { ctx.moveTo(X + i * 3 * zoom, Y); ctx.lineTo(X + i * 5 * zoom, Y - s * 0.6); }
        ctx.stroke();
      }
    }

    // ship
    const shipX = sx(S.ship.x), shipY = sy(S.ship.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(shipX, shipY + 40 * zoom, 50 * zoom, 14 * zoom, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(IMG.player, shipX - 48 * zoom, shipY - 48 * zoom, 96 * zoom, 96 * zoom);

    if (S.inv) for (const h of S.inv.village.huts) {
      if (!onScreen(h.x, h.y, 80)) continue;
      const X = sx(h.x), Y = sy(h.y), r = h.s * zoom, hue = S.inv.mission.natives.hue;
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y + 4 * zoom, r * 1.1, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsl(${hue},35%,45%)`; ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.9, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = `hsl(${hue},35%,58%)`; ctx.beginPath(); ctx.ellipse(X - r * 0.25, Y - r * 0.45, r * 0.35, r * 0.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1a1420'; ctx.beginPath(); ctx.ellipse(X, Y, r * 0.25, r * 0.4, 0, Math.PI, 0); ctx.fill();
    }
    if (S.raid && onScreen(S.raid.x, S.raid.y, 420)) drawRaidBase(ctx, sx(S.raid.x), sy(S.raid.y), zoom);
    if (S.ruins && onScreen(S.ruins.x, S.ruins.y, 200)) drawRuins(ctx, sx(S.ruins.x), sy(S.ruins.y), zoom);
    if (S.wormhole && onScreen(S.wormhole.x, S.wormhole.y, 220)) drawWormhole(ctx, sx(S.wormhole.x), sy(S.wormhole.y), zoom);

    // resource nodes
    for (const n of S.nodes) {
      if (!onScreen(n.x, n.y, 60)) continue;
      drawNode(ctx, n, sx(n.x), sy(n.y), zoom);
    }

    // sort aliens + pilot by y for depth
    const actors = S.aliens.map((a) => ({ y: a.y, a })).concat([{ y: pl.y, p: true }]);
    if (S.pet) actors.push({ y: S.pet.y, pet: true });
    for (const r of S.remotes || []) if (isFinite(r.x)) actors.push({ y: r.y, rem: r });
    if (S.city) for (const b of S.city.buildings) actors.push({ y: b.y, bld: b });
    actors.sort((u, v) => u.y - v.y);
    for (const o of actors) {
      if (o.bld) { if (onScreen(o.bld.x, o.bld.y, 220)) drawBuilding(ctx, o.bld, sx(o.bld.x), sy(o.bld.y), zoom); }
      else if (o.p) drawPilot(ctx, sx(pl.x), sy(pl.y), zoom, IMG);
      else if (o.pet) drawPetSprite(ctx, sx(S.pet.x), sy(S.pet.y), zoom);
      else if (o.rem) { // another online pilot exploring this planet
        const r = o.rem, X = sx(r.x), Y = sy(r.y);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(X, Y, 22 * zoom, 6 * zoom, 0, 0, Math.PI * 2); ctx.fill();
        if (window.Crew) Crew.drawSuit(ctx, r.look || {}, { t: S.time + r.id * 1.7, moving: !!r.moving, aim: r.aim, since: 9, hurt: 0 }, X, Y, 3.2 * zoom, r.face || 1);
        ctx.font = '700 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#7fd3ff'; ctx.fillText('◆ ' + r.name, X, Y - 105 * zoom);
      }
      else if (onScreen(o.a.x, o.a.y, 120) && o.a.turret) { drawTurret(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom); alienBar(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom); threatTag(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom); }
      else if (onScreen(o.a.x, o.a.y, 120 * (o.a.scale || 1))) { if (!AlienLook.draw(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom * (o.a.scale || 1), S.time)) drawAlien(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom); else alienBar(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom); threatTag(ctx, o.a, sx(o.a.x), sy(o.a.y), zoom); }
    }

    // shots
    for (const s of S.shots) { glow(ctx, sx(s.x), sy(s.y), (s.splash ? 7 : 4) * zoom, '#fff', s.color || '#5cf'); }
    if (S.booms) for (const b of S.booms) {
      const k = b.t / 0.35;
      ctx.fillStyle = `rgba(255,210,80,${0.5 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(sx(b.x), sy(b.y), b.r * zoom * (0.4 + k * 0.6), 0, Math.PI * 2); ctx.fill();
    }
    for (const s of S.spits) { if (!AlienLook.drawShot(ctx, s, sx(s.x), sy(s.y), zoom, S.time)) glow(ctx, sx(s.x), sy(s.y), 6 * zoom, '#cf6', '#7c2'); }
    S.corpses = S.corpses.filter((c) => AlienLook.drawDeath(ctx, c, sx(c.x), sy(c.y), zoom));

    // hazard haze
    for (const a of S.aliens) if (a.npc && onScreen(a.x, a.y, 120)) { // city trainer / elder name tags
      const q = a.npc === 'elder' ? (P.data.cityQuests || {})[S.planet.id] : null, mark = a.npc === 'elder' && (!q || q.status === 'offered' || (q.status === 'done' && (q.count || 0) < 2)) ? ' !' : '';
      ctx.font = '700 12px "Trebuchet MS", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = a.npc === 'trainer' ? '#7fe8ff' : '#ffd24a';
      ctx.fillText((a.npc === 'trainer' ? '🎓 Trainer' : '📜 Elder') + mark, sx(a.x), sy(a.y) - 70 * zoom);
    }
    drawFeaturesTop(ctx, sx, sy, zoom, W, H);
    if (S.cave) drawCaveDark(ctx, sx, sy, zoom, W, H);
    for (const h of S.det.hazards) { ctx.fillStyle = HAZE[h]; ctx.fillRect(0, 0, W, H); }
    if (pl.hitT > 0) {
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, 'rgba(255,30,30,0.35)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    // floating text
    ctx.textAlign = 'center'; ctx.font = '600 13px "Trebuchet MS", sans-serif';
    for (const f of S.floats) {
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.4); ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx(f.x), sy(f.y) - f.t * 30);
    }
    ctx.globalAlpha = 1;

    drawPrompts(ctx, sx, sy, zoom);
    drawHud(ctx, W, H);

    // crosshair
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2);
    ctx.moveTo(mouse.x - 14, mouse.y); ctx.lineTo(mouse.x - 5, mouse.y); ctx.moveTo(mouse.x + 5, mouse.y); ctx.lineTo(mouse.x + 14, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - 14); ctx.lineTo(mouse.x, mouse.y - 5); ctx.moveTo(mouse.x, mouse.y + 5); ctx.lineTo(mouse.x, mouse.y + 14);
    ctx.stroke();
  }

  function drawWormhole(ctx, X, Y, z) {
    const t = S.time, pull = S.wormhole.progress;
    const g = ctx.createRadialGradient(X, Y, 0, X, Y, 120 * z);
    g.addColorStop(0, 'rgba(10,0,30,0.95)'); g.addColorStop(0.35, 'rgba(110,60,220,0.55)'); g.addColorStop(1, 'rgba(60,140,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(X, Y, 120 * z, 80 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 3 * z;
    for (let i = 0; i < 7; i++) { // swirling arms
      const r = (25 + i * 13) * z, a0 = t * (2.2 - i * 0.18) + i * 0.9;
      ctx.strokeStyle = `hsla(${250 + i * 12},90%,${70 - i * 4}%,${0.75 - i * 0.07})`;
      ctx.beginPath(); ctx.ellipse(X, Y, r, r * 0.66, 0, a0, a0 + 2.4); ctx.stroke();
    }
    ctx.fillStyle = '#05000f'; ctx.beginPath(); ctx.ellipse(X, Y, 18 * z, 12 * z, 0, 0, Math.PI * 2); ctx.fill();
    // sparks spiralling in
    for (let i = 0; i < 14; i++) {
      const k = ((t * 0.6 + i / 14) % 1), a = i * 2.4 + t * 3, r = (1 - k) * 110 * z;
      ctx.fillStyle = `rgba(200,180,255,${k})`; ctx.fillRect(X + Math.cos(a) * r, Y + Math.sin(a) * r * 0.66, 3, 3);
    }
    if (pull > 0) { ctx.fillStyle = `rgba(150,100,255,${pull * 0.35})`; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); }
  }

  function drawRuins(ctx, X, Y, z) {
    const ru = S.ruins, tm = S.time;
    const col = ru.unique ? '255,210,90' : '210,150,255';
    // worn stone floor
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(X, Y + 6 * z, 120 * z, 46 * z, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(190,180,160,0.25)';
    ctx.beginPath(); ctx.ellipse(X, Y, 110 * z, 40 * z, 0, 0, Math.PI * 2); ctx.fill();
    // broken pillars (back ones first)
    const pills = ru.pillars.map((p) => ({ ...p, y: Math.sin(p.a) })).sort((a, b) => a.y - b.y);
    for (const p of pills) {
      const px = X + Math.cos(p.a) * 95 * z, py = Y + Math.sin(p.a) * 34 * z, h = (20 + 50 * p.h) * z;
      ctx.fillStyle = '#8d8676'; ctx.fillRect(px - 8 * z, py - h, 16 * z, h);
      ctx.fillStyle = '#a9a291'; ctx.fillRect(px - 8 * z, py - h, 5 * z, h);
      ctx.fillStyle = '#6d675a'; ctx.fillRect(px - 10 * z, py - 4 * z, 20 * z, 6 * z);
    }
    // central monolith
    if (!ru.done) {
      const pulse = 0.5 + 0.5 * Math.sin(tm * 3);
      glow(ctx, X, Y - 40 * z, 26 * z, `rgba(${col},${0.35 + pulse * 0.3})`, `rgba(${col},0.12)`);
      ctx.fillStyle = '#2a2633';
      ctx.beginPath(); ctx.moveTo(X - 14 * z, Y); ctx.lineTo(X - 10 * z, Y - 70 * z); ctx.lineTo(X, Y - 80 * z); ctx.lineTo(X + 10 * z, Y - 70 * z); ctx.lineTo(X + 14 * z, Y); ctx.fill();
      ctx.fillStyle = `rgba(${col},${0.6 + pulse * 0.4})`;
      for (let i = 0; i < 4; i++) ctx.fillRect(X - 3 * z, Y - (62 - i * 14) * z, 6 * z, 6 * z);
    } else {
      ctx.fillStyle = '#2a2633';
      ctx.beginPath(); ctx.moveTo(X - 14 * z, Y); ctx.lineTo(X - 9 * z, Y - 26 * z); ctx.lineTo(X + 4 * z, Y - 18 * z); ctx.lineTo(X + 14 * z, Y); ctx.fill();
    }
  }

  function glow(ctx, x, y, r, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.5);
    g.addColorStop(0, inner); g.addColorStop(0.4, outer); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.5, 0, Math.PI * 2); ctx.fill();
  }

  function drawNode(ctx, n, X, Y, z) {
    const R = RESOURCES[n.res], c = R.color, tm = S.time;
    if (n.dropped) { // a dropped supply crate
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y + 8 * z, 16 * z, 5 * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b5a3a'; ctx.fillRect(X - 13 * z, Y - 14 * z, 26 * z, 22 * z);
      ctx.fillStyle = '#8a7650'; ctx.fillRect(X - 13 * z, Y - 14 * z, 26 * z, 5 * z);
      ctx.fillStyle = c; ctx.fillRect(X - 4 * z, Y - 8 * z, 8 * z, 14 * z);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(X - 13 * z, Y - 14 * z, 26 * z, 22 * z);
      return;
    }
    // sparkle so harvestables stand out from scenery
    const tw = (Math.sin(tm * 3 + n.seed) + 1) / 2;
    ctx.fillStyle = `rgba(255,255,255,${0.25 + tw * 0.6})`;
    const gx = X + 14 * z, gy = Y - 26 * z, gs = (3 + tw * 3) * z;
    ctx.beginPath(); ctx.moveTo(gx, gy - gs); ctx.lineTo(gx + gs * 0.35, gy); ctx.lineTo(gx, gy + gs); ctx.lineTo(gx - gs * 0.35, gy); ctx.fill();
    ctx.beginPath(); ctx.moveTo(gx - gs, gy); ctx.lineTo(gx, gy + gs * 0.35); ctx.lineTo(gx + gs, gy); ctx.lineTo(gx, gy - gs * 0.35); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(X, Y + 8 * z, 20 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
    if (window.Icons && Icons.draw(ctx, n.res, X, Y - 12 * z + Math.sin(tm * 2 + n.seed) * 1.5 * z, 56 * z)) return; // item icon (icons.js)
    if (n.res === 'crystal' || R.look === 'crystal') {
      for (let i = -1; i <= 1; i++) {
        const h = (22 + Math.abs(i) * -6) * z;
        ctx.fillStyle = i ? c : (R.look === 'crystal' ? '#ffffff' : '#d8fbff');
        ctx.beginPath(); ctx.moveTo(X + i * 9 * z - 5 * z, Y + 6 * z); ctx.lineTo(X + i * 9 * z + i * 3 * z, Y - h); ctx.lineTo(X + i * 9 * z + 5 * z, Y + 6 * z); ctx.fill();
      }
      glow(ctx, X, Y - 6 * z, 6 * z, 'rgba(160,250,255,0.35)', 'rgba(120,240,255,0.1)');
    } else if (R.tool === 'drill') { // ore boulder with flecks
      ctx.fillStyle = '#4a4d52';
      ctx.beginPath(); ctx.ellipse(X, Y - 4 * z, 20 * z, 15 * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#5d6167';
      ctx.beginPath(); ctx.ellipse(X - 5 * z, Y - 8 * z, 11 * z, 7 * z, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c;
      const r = mulberry32(n.seed | 0);
      for (let i = 0; i < 6; i++) ctx.fillRect(X + (r() - 0.5) * 28 * z, Y - 4 * z + (r() - 0.5) * 18 * z, 4 * z, 4 * z);
    } else if (n.res === 'ice') {
      ctx.fillStyle = c;
      ctx.beginPath(); ctx.moveTo(X - 16 * z, Y + 4 * z); ctx.lineTo(X - 8 * z, Y - 14 * z); ctx.lineTo(X + 6 * z, Y - 10 * z); ctx.lineTo(X + 16 * z, Y + 4 * z); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(X - 6 * z, Y - 9 * z, 4 * z, 6 * z);
    } else if (n.res === 'kelp' || n.res === 'herbs' || R.look === 'plant') {
      ctx.strokeStyle = c; ctx.lineWidth = 3 * z;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) { const sw = Math.sin(tm * 2 + i + n.seed) * 3 * z; ctx.moveTo(X + i * 5 * z, Y + 4 * z); ctx.quadraticCurveTo(X + i * 6 * z + sw, Y - 10 * z, X + i * 7 * z + sw, Y - 20 * z); }
      ctx.stroke();
    } else if (n.res === 'relic') {
      ctx.save(); ctx.translate(X, Y - 14 * z); ctx.rotate(tm * 1.5);
      ctx.fillStyle = c; ctx.fillRect(-7 * z, -7 * z, 14 * z, 14 * z); ctx.restore();
      glow(ctx, X, Y - 14 * z, 8 * z, 'rgba(255,170,240,0.5)', 'rgba(255,120,230,0.15)');
    } else if (n.res === 'hide') {
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(X, Y - 4 * z, 14 * z, 8 * z, 0.3, 0, Math.PI * 2); ctx.fill();
    } else { // helium / spores: glowing bulbs
      for (let i = 0; i < 3; i++) {
        const bx = X + (i - 1) * 10 * z, by = Y - 8 * z - (i === 1 ? 6 * z : 0) + Math.sin(tm * 3 + i) * 2 * z;
        glow(ctx, bx, by, 5 * z, '#fff', c);
      }
    }
  }

  // health bar over sprite aliens
  // "Lv 3" tag over hostiles (once they're close or after you), "!" when hunting you
  function threatTag(ctx, a, X, Y, z) {
    const t = a.sp.threat; if (!t || !a.hostile || a.hidden) return;
    const d = Math.hypot(a.x - S.pilot.x, a.y - S.pilot.y); if (d > 700 && !a.chasing) return;
    const top = Y - (a.sp.size * 2.6 + 26) * z;
    ctx.save(); ctx.textAlign = 'center'; ctx.font = `700 ${Math.round(11 * Math.max(0.8, z))}px "Trebuchet MS", sans-serif`;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(`Lv ${t}${a.chasing && t >= 4 ? ' !' : ''}`, X + 1, top + 1);
    ctx.fillStyle = THREAT_COLOR[t]; ctx.fillText(`Lv ${t}${a.chasing && t >= 4 ? ' !' : ''}`, X, top);
    if (t >= 5) { ctx.strokeStyle = `rgba(210,107,255,${0.35 + 0.25 * Math.sin(S.time * 6)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X, Y + 2 * z, a.sp.size * 1.3 * z, a.sp.size * 0.4 * z, 0, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }

  function alienBar(ctx, a, X, Y, z) {
    if (a.hp >= a.sp.hp || a.hidden) return;
    const top = Y - (a.sp.size * 2.6 + 18) * z;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 16 * z, top, 32 * z, 4);
    ctx.fillStyle = a.hostile ? '#ff5a4a' : '#6f6'; ctx.fillRect(X - 16 * z, top, 32 * z * Math.max(0, a.hp / a.sp.hp), 4);
  }

  function drawAlien(ctx, a, X, Y, z) {
    const s = a.sp.size * z, bob = Math.sin(a.phase) * 3 * z;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(X, Y + 2 * z, s, s * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    // legs
    ctx.strokeStyle = `hsl(${a.sp.hue},55%,30%)`; ctx.lineWidth = 3 * z;
    ctx.beginPath();
    for (let i = -1; i <= 1; i += 2) { const k = a.moving ? Math.sin(a.phase + i) * 5 * z : 0; ctx.moveTo(X + i * s * 0.4, Y - s * 0.5); ctx.lineTo(X + i * s * 0.6 + k, Y); }
    ctx.stroke();
    // body
    const by = Y - s + bob;
    ctx.fillStyle = a.hurt > 0 ? '#fff' : `hsl(${a.sp.hue},65%,${a.hostile ? 42 : 55}%)`;
    ctx.beginPath(); ctx.ellipse(X, by, s, s * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    if (a.hostile) { // spikes
      ctx.fillStyle = `hsl(${a.sp.hue},70%,25%)`;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(X + i * s * 0.35 - 4 * z, by - s * 0.7); ctx.lineTo(X + i * s * 0.4, by - s * 1.15); ctx.lineTo(X + i * s * 0.35 + 4 * z, by - s * 0.7); ctx.fill(); }
    } else { // antennae
      ctx.strokeStyle = `hsl(${a.sp.hue},55%,35%)`; ctx.lineWidth = 2 * z;
      ctx.beginPath(); ctx.moveTo(X - s * 0.3, by - s * 0.7); ctx.lineTo(X - s * 0.5, by - s * 1.3); ctx.moveTo(X + s * 0.3, by - s * 0.7); ctx.lineTo(X + s * 0.5, by - s * 1.3); ctx.stroke();
      ctx.fillStyle = '#fff6a0'; ctx.beginPath(); ctx.arc(X - s * 0.5, by - s * 1.3, 3 * z, 0, 7); ctx.arc(X + s * 0.5, by - s * 1.3, 3 * z, 0, 7); ctx.fill();
    }
    // eyes look at pilot
    const look = Math.atan2(S.pilot.y - a.y, S.pilot.x - a.x);
    const n = a.sp.eyes;
    for (let i = 0; i < n; i++) {
      const ex = X + (n === 1 ? 0 : (i / (n - 1) - 0.5) * s * 0.9), ey = by - s * 0.15;
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex, ey, s * 0.22, 0, 7); ctx.fill();
      ctx.fillStyle = a.hostile ? '#c00' : '#111';
      ctx.beginPath(); ctx.arc(ex + Math.cos(look) * s * 0.08, ey + Math.sin(look) * s * 0.08, s * 0.11, 0, 7); ctx.fill();
    }
    if (a.hp < a.sp.hp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 16 * z, by - s * 1.5, 32 * z, 4);
      ctx.fillStyle = a.hostile ? '#ff5a4a' : '#6f6'; ctx.fillRect(X - 16 * z, by - s * 1.5, 32 * z * Math.max(0, a.hp / a.sp.hp), 4);
    }
  }

  function drawPilot(ctx, X, Y, z, IMG) {
    const pl = S.pilot;
    if (window.Crew && S.look) { // code-drawn astronaut (crew.js)
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(X, Y, 22 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
      Crew.drawSuit(ctx, S.look, { t: S.time, moving: pl.moving, aim: pl.aimR, since: pl.shootT > 0 ? 0.25 - pl.shootT : 9, hurt: pl.hitT > 0 ? pl.hitT : 0 }, X, Y, 3.2 * z, pl.face);
      return;
    }
    let row = 1, frame = 0;
    if (pl.shootT > 0) { row = 4; frame = Math.min(3, Math.floor((0.25 - pl.shootT) / 0.25 * 4)); }
    else if (pl.moving) { row = 3; frame = Math.floor(S.time * 10) % 4; }
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(X, Y, 20 * z, 6 * z, 0, 0, Math.PI * 2); ctx.fill();
    // sheet cells are 96px; character feet sit ~y=96 in the cell
    const size = 96 * z * 1.3;
    ctx.save(); ctx.translate(X, Y);
    if (pl.face < 0) ctx.scale(-1, 1);
    ctx.drawImage(IMG.pilot, frame * 96, row * 96, 96, 96, -size / 2 - 2 * z, -size + 2 * z, size, size);
    ctx.restore();
  }

  // ---- companion pet: follows you, and helps (see Crew.PETS perks) ----
  function updatePet(dt) {
    const pt = S.pet, pl = S.pilot; if (!pt || S.over) return;
    if (pl.prevHp != null && pl.hp < pl.prevHp - 0.01) { pl.lastHurt = S.time; if (pl.prevHp - pl.hp > 0.5) Sfx.play('pilotHurt'); } pl.prevHp = pl.hp;
    const tx = pl.x - pl.face * 48, ty = pl.y + 16, dx = tx - pt.x, dy = ty - pt.y, d = Math.hypot(dx, dy);
    if (d > 900) { pt.x = tx; pt.y = ty; }
    const sp = d > 28 ? Math.min(P.pilotSpeed() * 1.3, d * 4) : 0;
    pt.moving = sp > 15;
    if (pt.moving) { pt.x += (dx / d) * sp * dt; pt.y += (dy / d) * sp * dt; if (Math.abs(dx) > 6) pt.face = dx > 0 ? 1 : -1; } else pt.face = pl.face;
    pt.act = Math.max(0, pt.act - dt);
    if (pt.zap) { pt.zap.t -= dt; if (pt.zap.t <= 0) pt.zap = null; }
    if (pt.kind === 'orbie' && (pt.zapCd -= dt) <= 0) { // Guardian: zap the nearest hostile
      let best = null, bd = 300;
      for (const a of S.aliens) { if (!a.hostile || a.hidden || (S.inv && a.side === S.inv.side)) continue; const dd = Math.hypot(a.x - pt.x, a.y - pt.y); if (dd < bd) { bd = dd; best = a; } }
      if (best) { Sfx.play('zap', pt); best.hp -= 1.5; best.hurt = 0.15; best.killedByPilot = true; pt.zap = { x: best.x, y: best.y - 20, t: 0.15 }; pt.act = 0.3; pt.zapCd = 1.1; } else pt.zapCd = 0.3;
    }
    if (pt.kind === 'goober' && S.time - (pl.lastHurt || -99) > 4 && pl.hp < pl.maxHp && pl.hp > 0) { // Medic
      pl.hp = Math.min(pl.maxHp, pl.hp + 5 * dt); pl.prevHp = pl.hp;
      if ((pt.healT -= dt) <= 0) { pt.act = 0.7; pt.healT = 2.5; }
    }
  }
  function drawPetSprite(ctx, X, Y, z) {
    const pt = S.pet, P2 = Crew.PETS[pt.kind];
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(X, Y, 11 * z, 3.5 * z, 0, 0, Math.PI * 2); ctx.fill();
    Crew.drawPet(ctx, pt.kind, S.look.petColor || 0, { t: S.time + 0.37, moving: pt.moving, act: pt.act }, X, Y, 2.7 * z, pt.face);
    if (pt.zap) { // Orbie's zap
      const sxp = X + 2 * z * pt.face, syp = Y - (P2.float ? 28 : 20) * z, tx = X + (pt.zap.x - pt.x) * z, ty = Y + (pt.zap.y - pt.y) * z;
      ctx.strokeStyle = 'rgba(150,240,255,0.9)'; ctx.lineWidth = 2.5 * z; ctx.beginPath(); ctx.moveTo(sxp, syp);
      for (let i = 1; i < 5; i++) ctx.lineTo(sxp + (tx - sxp) * i / 5 + (Math.random() - 0.5) * 10 * z, syp + (ty - syp) * i / 5 + (Math.random() - 0.5) * 10 * z);
      ctx.lineTo(tx, ty); ctx.stroke();
    }
  }

  function drawPrompts(ctx, sx, sy, z) {
    const pl = S.pilot;
    ctx.textAlign = 'center'; ctx.font = '600 13px "Trebuchet MS", sans-serif';
    const label = (x, y, text, color) => {
      const w = ctx.measureText(text).width + 16;
      ctx.fillStyle = 'rgba(4,10,24,0.75)'; ctx.fillRect(x - w / 2, y - 15, w, 21);
      ctx.fillStyle = color || '#fff'; ctx.fillText(text, x, y);
    };
    if (Math.hypot(pl.x - S.ship.x, pl.y - S.ship.y) < 95) { label(sx(S.ship.x), sy(S.ship.y) - 62 * z, P.packUsed() ? '[E] Board ship · [C] Load pack into hold' : '[E] Board ship', '#8fe3b0'); return; }
    if (S.wormhole && Math.hypot(pl.x - S.wormhole.x, pl.y - S.wormhole.y) < 85) {
      const to = S.wormhole.link ? S.wormhole.link.to.name : 'destination unknown';
      label(sx(S.wormhole.x), sy(S.wormhole.y) - 95 * z, `[Hold E] Enter the wormhole — ${to}`, '#c49bff');
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx(S.wormhole.x) - 50, sy(S.wormhole.y) - 89 * z, 100, 6);
      ctx.fillStyle = '#c49bff'; ctx.fillRect(sx(S.wormhole.x) - 50, sy(S.wormhole.y) - 89 * z, 100 * S.wormhole.progress, 6);
      return;
    }
    if (S.treasure && Math.hypot(pl.x - S.treasure.x, pl.y - S.treasure.y) < 90) { const T = S.treasure; label(sx(T.x), sy(T.y) - 44 * z, '[Hold E] Dig up the stash', '#ffd24a'); ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx(T.x) - 50, sy(T.y) - 38 * z, 100, 6); ctx.fillStyle = '#ffd24a'; ctx.fillRect(sx(T.x) - 50, sy(T.y) - 38 * z, 100 * T.progress, 6); return; }
    if (S.caveSite && Math.hypot(pl.x - S.caveSite.x, pl.y - S.caveSite.y) < 100) { label(sx(S.caveSite.x), sy(S.caveSite.y) - 112 * z, P.data.cavesCleared[S.planet.id] ? `[E] Enter the ${S.caveSite.name} (cleared)` : `[E] Enter the ${S.caveSite.name}  ${'☠'.repeat(S.caveSite.diff)}`, '#ffb08a'); return; }
    if (S.cave && Math.hypot(pl.x - S.cave.entry.x, pl.y - S.cave.entry.y) < 100) { label(sx(S.cave.entry.x), sy(S.cave.entry.y) - 60 * z, '[E] Leave the cave', '#fff0c8'); return; }
    if (S.cave && S.cave.chest && !S.cave.opened && Math.hypot(pl.x - S.cave.chest.x, pl.y - S.cave.chest.y) < 80) { label(sx(S.cave.chest.x), sy(S.cave.chest.y) - 60 * z, '[E] Open the hoard', '#ffd24a'); return; }
    { const npc = S.aliens.find((a) => a.npc && Math.hypot(pl.x - a.x, pl.y - a.y) < 75); if (npc) { label(sx(npc.x), sy(npc.y) - 90 * z, npc.npc === 'trainer' ? '[E] Train skills' : '[E] Speak with the elder', npc.npc === 'trainer' ? '#7fe8ff' : '#ffd24a'); return; } }
    if (S.raid && !S.raid.done && Math.hypot(pl.x - S.raid.vault.x, pl.y - S.raid.vault.y) < 95) {
      const V = S.raid.vault;
      if (!S.raid.cleared) { label(sx(V.x), sy(V.y) - 70 * z, `Vault sealed: defeat every defender first (${S.raid.left} left)`, '#ff8a7a'); return; }
      label(sx(V.x), sy(V.y) - 70 * z, '[Hold E] Crack the vault', '#ffd24a');
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx(V.x) - 50, sy(V.y) - 64 * z, 100, 6);
      ctx.fillStyle = '#ffd24a'; ctx.fillRect(sx(V.x) - 50, sy(V.y) - 64 * z, 100 * V.progress, 6);
      return;
    }
    if (S.ruins && !S.ruins.done && Math.hypot(pl.x - S.ruins.x, pl.y - S.ruins.y) < 90) {
      label(sx(S.ruins.x), sy(S.ruins.y) - 100 * z, '[Hold E] Excavate ancient ruins', '#e0b0ff');
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx(S.ruins.x) - 50, sy(S.ruins.y) - 94 * z, 100, 6);
      ctx.fillStyle = '#e0b0ff'; ctx.fillRect(sx(S.ruins.x) - 50, sy(S.ruins.y) - 94 * z, 100 * S.ruins.progress, 6);
      return;
    }
    const friend = nearest(S.aliens, pl.x, pl.y, 75, (a) => !a.hostile && a.side !== 'invader');
    if (friend) { label(sx(friend.x), sy(friend.y) - friend.sp.size * 2.4 * z, `[E] Talk to ${friend.sp.name}`, '#bfffbf'); return; }
    const node = nearest(S.nodes, pl.x, pl.y, 60);
    if (node) {
      const R = RESOURCES[node.res], ok = node.dropped || P.canHarvest(node.res);
      const verb = node.dropped ? 'Pick up' : R.tool === 'drill' ? 'Mine' : 'Gather';
      label(sx(node.x), sy(node.y) - 40 * z, ok ? `[Hold E] ${verb} ${R.name} (${node.amount})` : `${R.name} — needs Mining Drill`, ok ? '#fff' : '#ff9a7a');
      if (S.harvestNode === node && ok) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(sx(node.x) - 30, sy(node.y) - 34 * z, 60, 5);
        ctx.fillStyle = R.color; ctx.fillRect(sx(node.x) - 30, sy(node.y) - 34 * z, 60 * S.harvest, 5);
      }
    }
  }

  function drawHud(ctx, W, H) {
    const pl = S.pilot;
    const panel = (x, y, w, h) => {
      ctx.fillStyle = 'rgba(6,12,28,0.75)'; ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(120,190,255,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    };
    // top-left: planet + vitals
    panel(16, 16, 300, 112 + (S.loot ? 20 : 0) + (S.inv ? 20 : 0));
    ctx.textAlign = 'left';
    ctx.font = '700 15px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(S.planet.name.toUpperCase(), 28, 38);
    ctx.font = '11px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(160,210,255,0.8)';
    ctx.fillText('HEALTH', 28, 58);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(80, 49, 190, 10);
    const f = Math.max(0, Math.min(1, pl.hp / pl.maxHp));
    ctx.fillStyle = f > 0.5 ? '#5ee08a' : f > 0.25 ? '#ffc24a' : '#ff5a4a'; ctx.fillRect(80, 49, 190 * f, 10);
    ctx.fillStyle = 'rgba(220,232,255,0.85)'; ctx.font = '12px "Trebuchet MS", sans-serif';
    const pf = P.packUsed() >= P.packCap();
    ctx.fillStyle = pf ? '#ffb07a' : 'rgba(220,232,255,0.85)';
    ctx.fillText(`Pack ${P.packUsed()}/${P.packCap()}   ·   Ship hold ${P.cargoUsed()}/${P.cargoCap()}   ·   ${P.data.credits} cr   ·   ${P.weapon().name}`, 28, 80);
    if (S.missing.length) {
      ctx.fillStyle = Math.sin(S.time * 6) > 0 ? '#ff7a6a' : '#ffb0a0';
      ctx.fillText('⚠ No ' + S.missing.map((g) => ITEMS[g].name).join(', ') + ' — losing health!', 28, 100);
    } else {
      ctx.fillStyle = 'rgba(160,230,180,0.8)';
      ctx.fillText(S.det.hazards.length ? 'Suit systems nominal' : 'Conditions safe', 28, 100);
    }
    ctx.fillStyle = 'rgba(200,215,240,0.6)'; ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.fillText('WASD move · mouse aim · click/SPACE shoot · E interact · C cargo', 28, 118);
    let ly = 138;
    if (S.loot) { ctx.fillStyle = '#ffd24a'; ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillText('Carrying: ' + S.loot.name + ' — return to ship!', 28, ly); ly += 20; }
    if (S.cave) { ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffb08a'; ctx.fillText(S.cave.boss ? `🕳 ${S.cave.name}: find and slay its lord` : S.cave.chest && !S.cave.opened ? '🕳 The hoard awaits: open it!' : `🕳 ${S.cave.name}: head for the light to leave`, 28, ly); ly += 20; }
    if (!S.cave && S.treasure) { ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#ffd24a'; ctx.fillText('💰 A tip says a stash is buried here: look for the X (on radar)', 28, ly); ly += 20; }
    if (S.cave) {} else if (S.city) { ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#7fe8ff'; ctx.fillText(`${S.city.tier === 'city' ? '🏙' : '🏘'} ${S.city.name}: trainer & elder in the plaza (on radar)`, 28, ly); ly += 20; }
    if (S.raid) { ctx.font = '600 12px "Trebuchet MS", sans-serif'; ctx.fillStyle = S.raid.done ? '#ffd24a' : '#ff9a7a'; ctx.fillText(S.raid.done ? '🏴 Artifact recovered — return to your ship!' : S.raid.cleared ? '🏴 Outpost cleared — crack the vault (hold E)' : `🏴 Raid: ${S.raid.left} of ${S.raid.total} defenders left`, 28, ly); ly += 20; }
    if (S.inv) {
      ctx.font = '600 12px "Trebuchet MS", sans-serif';
      const m = S.inv.mission;
      ctx.fillStyle = S.inv.side === 'native' ? '#7fd3ff' : '#ff8a7a';
      ctx.fillText(S.inv.done ? '⚔ Battle won — return to your ship!' : S.inv.side === 'native' ? `⚔ Defending the ${m.natives.name} — ${S.inv.left ?? '?'} invaders left` : `⚔ Raiding with the ${m.invaders.name} — ${S.inv.left ?? '?'} defenders left`, 28, ly);
    }

    // surface radar
    const R = Math.max(60, Math.min(90, Math.min(W, H) * 0.11)), cx = W - R - 24, cy = R + 24, range = 1300, k = R / range;
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fillStyle = 'rgba(4,8,20,0.78)'; ctx.fill(); ctx.clip();
    ctx.strokeStyle = 'rgba(90,170,255,0.14)';
    for (let i = 1; i <= 2; i++) { ctx.beginPath(); ctx.arc(cx, cy, (R * i) / 2, 0, 7); ctx.stroke(); }
    const scanner = P.has('scanner');
    for (const n of S.nodes) {
      const d = Math.hypot(n.x - pl.x, n.y - pl.y);
      if (!scanner && d > 350) continue;
      ctx.fillStyle = RESOURCES[n.res].color; ctx.fillRect(cx + (n.x - pl.x) * k - 1.5, cy + (n.y - pl.y) * k - 1.5, 3, 3);
    }
    for (const a of S.aliens) {
      const d = Math.hypot(a.x - pl.x, a.y - pl.y);
      if (!scanner && d > 700 && !a.side) continue;
      ctx.fillStyle = isAlly(a) ? '#7fd3ff' : a.hostile ? '#ff4d4d' : '#6f6';
      ctx.beginPath(); ctx.arc(cx + (a.x - pl.x) * k, cy + (a.y - pl.y) * k, 2.5, 0, 7); ctx.fill();
    }
    // wormhole marker: shown once seen, if a Mk3 scan detected it, or when close
    if (S.wormhole) {
      const v2 = P.view(S.planet, S.det);
      if (S.holeSeen || v2.lvl >= 3 || Math.hypot(S.wormhole.x - pl.x, S.wormhole.y - pl.y) < 900) {
        let wx = (S.wormhole.x - pl.x) * k, wy = (S.wormhole.y - pl.y) * k; const wd = Math.hypot(wx, wy);
        if (wd > R - 7) { wx *= (R - 7) / wd; wy *= (R - 7) / wd; }
        ctx.strokeStyle = '#c49bff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx + wx, cy + wy, 5, S.time * 4, S.time * 4 + 4.5); ctx.stroke();
      }
    }
    // ruins: always shown if a Mk3 scan picked up the signal, otherwise only once seen/nearby
    if (S.ruins && !S.ruins.done) {
      const v = P.view(S.planet, S.det);
      const dR = Math.hypot(S.ruins.x - pl.x, S.ruins.y - pl.y);
      if (v.ruins === 'signal' || v.ruins === 'strong' || S.ruinsSeen || dR < 700) {
        let rx = (S.ruins.x - pl.x) * k, ry = (S.ruins.y - pl.y) * k; const rd = Math.hypot(rx, ry);
        if (rd > R - 6) { rx *= (R - 6) / rd; ry *= (R - 6) / rd; }
        ctx.save(); ctx.translate(cx + rx, cy + ry); ctx.rotate(Math.PI / 4);
        ctx.fillStyle = S.ruins.unique ? '#ffd24a' : '#e0b0ff'; ctx.fillRect(-4, -4, 8, 8); ctx.restore();
      }
    }
    for (const [o, col] of [[S.city, '#7fe8ff'], [S.caveSite, '#ffb08a'], [S.treasure, '#ffd24a']]) { if (!o) continue; let ox = (o.x - pl.x) * k, oy = (o.y - pl.y) * k; const od = Math.hypot(ox, oy); if (od > R - 6) { ox *= (R - 6) / od; oy *= (R - 6) / od; } ctx.fillStyle = col; ctx.beginPath(); if (o === S.city) ctx.arc(cx + ox, cy + oy, 5, 0, Math.PI * 2); else { ctx.moveTo(cx + ox, cy + oy - 6); ctx.lineTo(cx + ox + 6, cy + oy + 5); ctx.lineTo(cx + ox - 6, cy + oy + 5); } ctx.fill(); }
    if (S.raid) { let bx2 = (S.raid.x - pl.x) * k, by2 = (S.raid.y - pl.y) * k; const bd = Math.hypot(bx2, by2); if (bd > R - 6) { bx2 *= (R - 6) / bd; by2 *= (R - 6) / bd; } ctx.fillStyle = S.raid.f.color; ctx.fillRect(cx + bx2 - 5, cy + by2 - 5, 10, 10); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.strokeRect(cx + bx2 - 5, cy + by2 - 5, 10, 10); }
    if (S.inv) {
      let vx2 = (S.inv.village.x - pl.x) * k, vy2 = (S.inv.village.y - pl.y) * k; const vd = Math.hypot(vx2, vy2);
      if (vd > R - 6) { vx2 *= (R - 6) / vd; vy2 *= (R - 6) / vd; }
      ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx + vx2, cy + vy2, 6, 0, 7); ctx.stroke();
    }
    // ship marker (clamped to rim)
    let shx = (S.ship.x - pl.x) * k, shy = (S.ship.y - pl.y) * k; const sd = Math.hypot(shx, shy);
    if (sd > R - 6) { shx *= (R - 6) / sd; shy *= (R - 6) / sd; }
    ctx.fillStyle = '#fff'; ctx.fillRect(cx + shx - 4, cy + shy - 4, 8, 8);
    ctx.fillStyle = '#6fd3ff'; ctx.beginPath(); ctx.arc(cx, cy, 3, 0, 7); ctx.fill();
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.strokeStyle = 'rgba(120,190,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'center'; ctx.font = '10px "Trebuchet MS", sans-serif'; ctx.fillStyle = 'rgba(160,210,255,0.8)';
    ctx.fillText(scanner ? 'BIO-SCANNER' : 'SHORT RANGE', cx, cy + R + 16);

    // dialog
    if (S.dialog) {
      const w = Math.min(600, W - 40), x = (W - w) / 2;
      ctx.font = '14px "Trebuchet MS", sans-serif';
      const text = S.dialog.gold ? S.dialog.text : '"' + S.dialog.text + '"';
      const lines = [], words = text.split(' ');
      let line = '';
      for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (ctx.measureText(t).width > w - 32 && line) { lines.push(line); line = wd; } else line = t; }
      lines.push(line);
      const h = 44 + lines.length * 20 + (S.dialog.gift ? 20 : 0), y = H - h - 24;
      panel(x, y, w, h);
      ctx.textAlign = 'left';
      ctx.font = '700 13px "Trebuchet MS", sans-serif'; ctx.fillStyle = S.dialog.gold ? '#ffd24a' : '#9f9';
      ctx.fillText(S.dialog.who, x + 16, y + 24);
      ctx.font = '14px "Trebuchet MS", sans-serif'; ctx.fillStyle = '#fff';
      lines.forEach((l, i) => ctx.fillText(l, x + 16, y + 48 + i * 20));
      if (S.dialog.gift) { ctx.fillStyle = '#ffd24a'; ctx.fillText(S.dialog.gift, x + 16, y + 48 + lines.length * 20); }
    }
  }

  window.Surface = {
    start, update: (dt) => S && S.view && update(dt, S.view), render, notify,
    active: () => !!S && !S.over,
    _debug: () => S,
    // multiplayer: my astronaut's state out, other pilots' astronauts on this planet in
    pilotState: () => S && { x: Math.round(S.pilot.x), y: Math.round(S.pilot.y), f: S.pilot.face, a: +(S.pilot.aimR || 0).toFixed(2), mv: S.pilot.moving ? 1 : 0 },
    setRemotes: (l) => { if (S) S.remotes = l; },
    nearShip: () => !!S && !S.over && Math.hypot(S.pilot.x - S.ship.x, S.pilot.y - S.ship.y) < 140,
    // drop items on the ground as a pile you can pick back up quickly (no tools needed)
    drop(res, n) { if (!S || S.over || n <= 0) return; const a = Math.random() * 6.28; S.nodes.push({ x: S.pilot.x + Math.cos(a) * 34, y: S.pilot.y + Math.sin(a) * 34, res, amount: n, dropped: true, seed: Math.random() * 1000 }); },
  };
})();
