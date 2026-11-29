// missions.js — mission board offers, accepted missions, progress and rewards.
// Mission types:
//   bounty   (good) destroy N pirate ships
//   raid     (evil) destroy N trader ships for a pirate contact
//   invasion (either) natives of a planet are being invaded — land and pick a side
//   courier  (good) deliver a sealed package to a spaceport — completes when you land there
//   smuggle  (evil) run hidden cargo to a planet — pays well, Accord patrols don't like it
//   survey   (good) scan or land on an uncharted planet
//   fetch    (good) bring N of a resource back to whoever asked (vendor or natives)
//   strike   (evil) destroy N military patrol ships for the rebels
//   assault  (good) raid an enemy outpost on a planet's surface: kill every defender, crack the vault, keep the rare artifact
// Sources: the comm network (Mission Log, L), spaceport boards, shop vendors, native requests, hailed ships.
(function () {
  'use strict';
  const P = window.Profile;
  const { mulberry32, hash2, CHUNK } = window.World;
  const BASE_ACTIVE = 5;
  const maxActive = () => BASE_ACTIVE + (window.Pilot ? Pilot.missionSlots() : 0); // pilot levels unlock more
  const LEAD_LIFE = 30 * 60 * 1000; // saved offers expire after 30 minutes

  let universe = null, seed = 0;
  const offerCache = new Map(); // planet id -> { t, offers }
  let nextId = Date.now() % 100000;

  function init(u, s) { universe = u; seed = s; if (!P.data.leads) P.data.leads = []; }
  const active = () => P.data.missions;
  const registry = new Map(); // id -> every offer generated this session (so any screen can accept it)
  const gone = new Set();     // offer keys accepted or dismissed this session
  const reg = (m) => { registry.set(m.id, m); return m; };
  const slot = () => Math.floor(Date.now() / 300000); // offers refresh every 5 minutes
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const pl = (p) => ({ id: p.id, x: p.x, y: p.y, r: p.r, name: p.name, type: p.type });
  const tierAt = (x, y) => 1 + Math.min(3, Math.floor(Math.hypot(x, y) / 25000));
  const SYL = ['Va', 'Kor', 'Del', 'Mi', 'Ras', 'Tor', 'Ven', 'Ul', 'Zan', 'Cri', 'Bo', 'Lex', 'Sa', 'Dru', 'Fen', 'Ix'];
  function person(r) { return SYL[(r() * SYL.length) | 0] + SYL[(r() * SYL.length) | 0].toLowerCase(); }

  // ---------- new mission builders ----------
  function spaceportNear(x, y, r, minD, maxD, excludeId) {
    const c = universe.planetsNear(x, y, maxD).filter((p) => p.id !== excludeId && Math.hypot(p.x - x, p.y - y) > minD
      && !active().some((m) => m.planet && m.planet.id === p.id) && Planets.details(p, seed).spaceport && !guarded(p));
    return c.length ? c[(r() * c.length) | 0] : null;
  }
  const guarded = (p) => { const b = Planets.details(p, seed).boss; return b && !(P.data.bossesDefeated || {})[p.id]; };
  function courier(x, y, r, giver, excludeId) {
    const p = spaceportNear(x, y, r, 3000, 18000, excludeId); if (!p) return null;
    const d = Math.hypot(p.x - x, p.y - y), pay = Math.round(120 + d / 25) * tierAt(p.x, p.y);
    const what = ['medical supplies', 'sealed diplomatic mail', 'engine parts', 'a crate of seeds', 'data cores', 'spare reactor coils'][(r() * 6) | 0];
    return { id: 'm' + nextId++, type: 'courier', align: 'good', giver, planet: pl(p), cargo: what,
      title: `Courier: ${what} to ${p.name}`, desc: `${giver} needs ${what} delivered to the spaceport on ${p.name} (${(d / 1000).toFixed(1)}k away). Land there to deliver.`,
      reward: pay, karma: 3 };
  }
  function smuggle(x, y, r, giver, excludeId) {
    const c = universe.planetsNear(x, y, 16000).filter((p) => p.id !== '0:0' && p.id !== excludeId && Math.hypot(p.x - x, p.y - y) > 3000 && !guarded(p));
    if (!c.length) return null;
    const p = c[(r() * c.length) | 0], d = Math.hypot(p.x - x, p.y - y), pay = Math.round(300 + d / 12) * tierAt(p.x, p.y);
    return { id: 'm' + nextId++, type: 'smuggle', align: 'evil', giver, planet: pl(p), cargo: 'unmarked crates',
      title: `Smuggling run to ${p.name}`, desc: `${giver} wants unmarked crates dropped on ${p.name} (${(d / 1000).toFixed(1)}k away). Don't ask what's inside. Land there to drop them.`,
      reward: pay, karma: -8 };
  }
  function survey(x, y, r, giver) {
    const c = universe.planetsNear(x, y, 15000).filter((p) => p.id !== '0:0' && !P.knowledge(p.id) && Math.hypot(p.x - x, p.y - y) > 2500
      && !active().some((m) => m.planet && m.planet.id === p.id));
    if (!c.length) return null;
    const p = c[(r() * c.length) | 0], d = Math.hypot(p.x - x, p.y - y);
    return { id: 'm' + nextId++, type: 'survey', align: 'good', giver, planet: pl(p),
      title: `Survey an uncharted world`, desc: `${giver} is paying for data on an uncharted planet ${(d / 1000).toFixed(1)}k away. Scan it (R) from orbit or land on it.`,
      reward: Math.round(140 + d / 40) * tierAt(p.x, p.y), karma: 2 };
  }
  const FETCHABLE = Object.keys(window.Planets.RESOURCES).filter((k) => window.Planets.RESOURCES[k].tier <= 2);
  function fetch(planet, r, giver, pool) {
    const opts = (pool || FETCHABLE).filter((k) => FETCHABLE.includes(k));
    if (!opts.length) return null;
    const res = opts[(r() * opts.length) | 0], R = window.Planets.RESOURCES[res], n = 3 + ((r() * 4) | 0);
    return { id: 'm' + nextId++, type: 'fetch', align: 'good', giver, planet: pl(planet), res, count: n,
      title: `Bring ${n} ${R.name} to ${planet.name}`, desc: `${giver} on ${planet.name} needs ${n} ${R.name}. Harvest or buy them, then land back here with them in your hold.`,
      reward: Math.round(n * R.base * 2.2 + 80), karma: 4 };
  }
  function bounty(x, y, r, giver, faction) {
    const n = 2 + ((r() * 4) | 0), t = tierAt(x, y);
    if (faction === 'military') return { id: 'm' + nextId++, type: 'strike', faction: 'military', count: n, progress: 0, align: 'evil', giver,
      title: `Strike: ${n} patrol ships`, desc: `${giver} wants the patrols thinned out. Destroy ${n} military ships anywhere.`, reward: n * (220 + t * 60), karma: -12 };
    if (faction === 'trader') return { id: 'm' + nextId++, type: 'raid', faction: 'trader', count: n, progress: 0, align: 'evil', giver,
      title: `Raid: ${n} trade ships`, desc: `${giver} wants the trade lanes bled dry. Destroy ${n} trader ships.`, reward: n * (190 + t * 50), karma: -15 };
    return { id: 'm' + nextId++, type: 'bounty', faction: 'pirate', count: n, progress: 0, align: 'good', giver,
      title: `Bounty: ${n} pirate ships`, desc: `${giver} is paying for every pirate you blow out of the sky. Destroy ${n} pirate ships anywhere.`, reward: n * (140 + t * 40), karma: 10 };
  }

  // base raid: an outpost on a wild world. Difficulty 1–5 grows with distance from Haven and your pilot level.
  const RAIDERS = [
    { name: 'Crimson Fang', who: 'pirates', seed: 1101, color: '#ff5a4a' },
    { name: 'Void Cult', who: 'cultists', seed: 2202, color: '#c46cff' },
    { name: 'Iron Syndicate', who: 'mercenaries', seed: 3303, color: '#ffb84a' },
    { name: 'Black Sun', who: 'raiders', seed: 4404, color: '#7fd3ff' },
  ];
  function assault(x, y, r, giver) {
    const c = universe.planetsNear(x, y, 22000).filter((p) => p.id !== '0:0' && Math.hypot(p.x - x, p.y - y) > 3000 && !guarded(p)
      && !Planets.details(p, seed).spaceport && !active().some((m) => m.planet && m.planet.id === p.id));
    if (!c.length) return null;
    const p = c[(r() * c.length) | 0], d0 = Math.hypot(p.x, p.y), lvl = window.Pilot ? Pilot.level() : 1;
    const diff = Math.max(1, Math.min(5, 1 + Math.floor(d0 / 22000 + (lvl - 1) / 50 + r() * 0.8)));
    const f = RAIDERS[(r() * RAIDERS.length) | 0];
    return { id: 'm' + nextId++, type: 'assault', align: 'good', giver, planet: pl(p), diff, faction: f, relicSeed: (r() * 1e9) | 0,
      title: `Raid: ${f.name} outpost on ${p.name}`,
      desc: `The ${f.name} ${f.who} have dug in on ${p.name} (${(Math.hypot(p.x - x, p.y - y) / 1000).toFixed(1)}k away). Land, wipe out every defender, then crack their vault. Whatever rare artifact is inside is yours. Difficulty: ${'☠'.repeat(diff)}${diff >= 4 ? ' (heavily defended)' : ''}.`,
      reward: Math.round((900 + 700 * diff) * (1 + d0 / 80000)), karma: 6 };
  }

  // ---------- sources ----------
  const cache = new Map(); // key -> offers
  function cached(key, make) {
    const k = key + '@' + slot();
    if (!cache.has(k)) cache.set(k, make(mulberry32(hash2(k.length, [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7), seed + 77))));
    return cache.get(k).filter((o) => o && !gone.has(o.id) && !active().some((m) => m.id === o.id));
  }
  // the galactic comm network — open contracts you can take from anywhere (Mission Log)
  function network(x, y) {
    const gx = Math.floor(x / 20000), gy = Math.floor(y / 20000);
    return cached(`net:${gx}:${gy}`, (r) => {
      const o = [bounty(x, y, r, 'Accord Security'), survey(x, y, r, 'The Cartographers\' Guild'), courier(x, y, r, 'Interstellar Post')];
      if (r() < 0.6) { const ip = pickInvasionPlanet(x, y, r, null); if (ip) { const inv = invasionAt(ip, r); inv.align = 'either'; inv.giver = 'Distress relay'; o.push(inv); } }
      o.push(r() < 0.5 ? smuggle(x, y, r, 'An encrypted channel') : bounty(x, y, r, 'An encrypted channel', 'trader'));
      if (r() < 0.5) o.push(assault(x, y, r, 'Accord Special Operations'));
      return o.filter(Boolean).map((m) => { m.source = 'Comm network'; return reg(m); });
    });
  }
  // one job per shop vendor at a spaceport
  function vendorJob(planet, shop, det) {
    return cached(`v:${planet.id}:${shop}`, (r) => {
      if (r() > 0.75) return [];
      const who = `${person(r)} at the ${window.Planets.SHOPS[shop] || shop}`;
      const dom = Domains.at(planet.x, planet.y), shady = dom && (dom.kind === 'clan' || dom.kind === 'rebels');
      let m;
      if (shop === 'market') m = shady && r() < 0.5 ? smuggle(planet.x, planet.y, r, who, planet.id) : fetch(planet, r, who, FETCHABLE.filter((k) => !det.resources.includes(k)));
      else if (shop === 'armory') m = bounty(planet.x, planet.y, r, who, shady ? 'trader' : 'pirate');
      else if (shop === 'tools') m = survey(planet.x, planet.y, r, who);
      else m = courier(planet.x, planet.y, r, who, planet.id);
      if (!m) return [];
      m.source = `Vendor · ${planet.name}`;
      return [reg(m)];
    })[0] || null;
  }
  // friendly natives on wild worlds sometimes ask for help
  function nativeRequest(planet, det) {
    if (det.spaceport) return null;
    const k = P.knowledge(planet.id), friends = det.aliens.filter((a) => !a.hostile && k && k.species && k.species[a.name] && k.species[a.name] !== 'hostile');
    if (!friends.length) return null;
    return cached(`n:${planet.id}`, (r) => {
      if (r() > 0.5) return [];
      const sp = friends[(r() * friends.length) | 0];
      const m = fetch(planet, r, `The ${sp.name}`, FETCHABLE.filter((x) => !det.resources.includes(x)));
      if (!m) return [];
      m.source = `Natives · ${planet.name}`; m.desc += ' They have little to give but will remember your kindness.'; m.karma = 8;
      return [reg(m)];
    })[0] || null;
  }
  // some ships have work for you when you hail them
  function hailJob(npc) {
    if (npc.job !== undefined) return npc.job && !gone.has(npc.job.id) && !active().some((m) => m.id === npc.job.id) ? npc.job : null;
    const r = mulberry32((Math.random() * 1e9) | 0), x = npc.ship.x, y = npc.ship.y;
    let m = null;
    if (r() < 0.45) {
      const who = `${person(r)}, ${{ trader: 'freighter captain', military: 'patrol commander', pirate: 'pirate captain', rebel: 'rebel cell leader', smuggler: 'a "grain hauler"', salvager: 'salvage boss' }[npc.faction] || 'a pilot'}`;
      if (npc.faction === 'trader') m = r() < 0.7 ? courier(x, y, r, who) : bounty(x, y, r, who);
      else if (npc.faction === 'military') m = bounty(x, y, r, who);
      else if (npc.faction === 'pirate') m = bounty(x, y, r, who, 'trader');
      else if (npc.faction === 'rebel') m = bounty(x, y, r, who, 'military');
      else if (npc.faction === 'smuggler') m = smuggle(x, y, r, who);
      else if (npc.faction === 'salvager') m = survey(x, y, r, who);
    }
    if (m) { m.source = 'Hailed ship'; reg(m); }
    npc.job = m;
    return m;
  }

  // ---------- leads: offers saved to your Mission Log ----------
  function leads() {
    const now = Date.now();
    P.data.leads = (P.data.leads || []).filter((m) => m.expires > now && !active().some((a) => a.id === m.id));
    return P.data.leads;
  }
  function addLead(m) {
    if (leads().some((x) => x.id === m.id) || active().some((x) => x.id === m.id)) return false;
    m.expires = Date.now() + LEAD_LIFE; P.data.leads.push(m); P.save(); return true;
  }
  function dismiss(id) { gone.add(id); P.data.leads = leads().filter((m) => m.id !== id); P.save(); }
  const offer = (id) => registry.get(id) || leads().find((m) => m.id === id) || null;

  // pick a planet near (x,y) for an invasion; natives = a friendly species there (or a new one)
  function invasionAt(planet, r) {
    const det = Planets.details(planet, seed);
    const natives = Object.assign({}, det.aliens.find((a) => !a.hostile) || Planets.makeSpecies(r, false, planet.type));
    const invaders = Planets.makeSpecies(r, true, (r() * 6) | 0, { mobile: true }); // invaders come from somewhere else
    if (!invaders.look || invaders.look.kind === 'blob' || invaders.look.kind === 'mush') invaders.ranged = r() < 0.5;
    invaders.hp = Math.max(4, invaders.hp - 2);
    natives.hp = Math.max(6, natives.hp); natives.ranged = true; if (!natives.shot) natives.shot = 'spore';
    const tier = Math.min(4, 1 + Math.floor(Math.hypot(planet.x, planet.y) / 20000));
    return {
      id: 'm' + nextId++, type: 'invasion', planetId: planet.id,
      planet: { id: planet.id, x: planet.x, y: planet.y, r: planet.r, name: planet.name, type: planet.type },
      natives, invaders, side: null,
      title: `Invasion of ${planet.name}`,
      desc: `The ${natives.name} of ${planet.name} are under attack by ${invaders.name} invaders. Land there and choose a side.`,
      rewardGood: 350 + tier * 150, rewardEvil: 500 + tier * 200, karmaGood: 20, karmaEvil: -25,
    };
  }

  function pickInvasionPlanet(x, y, r, excludeId) {
    const cands = universe.planetsNear(x, y, 15000).filter((p) => {
      if (p.id === '0:0' || p.id === excludeId || p.station) return false;
      const d = Math.hypot(p.x - x, p.y - y);
      return d > 2500 && !active().some((m) => m.planetId === p.id);
    });
    if (!cands.length) return null;
    return cands[(r() * cands.length) | 0];
  }

  function offersFor(planet) {
    const c = offerCache.get(planet.id);
    if (c && performance.now() - c.t < 5 * 60 * 1000) return c.offers.filter((o) => !active().some((m) => m.id === o.id));
    const r = mulberry32(hash2(planet.x | 0, (planet.y | 0) + Math.floor(performance.now() / 300000), seed + 55));
    const dist = Math.hypot(planet.x, planet.y), tier = 1 + Math.min(3, Math.floor(dist / 25000));
    const offers = [];
    // where bounty/raid targets are most common: nearest pirate clan / merchant guild territory
    const areaOf = (kind) => {
      const ds = Domains.near(planet.x, planet.y, 60000).filter((d) => d.kind === kind);
      ds.sort((a, b) => Math.hypot(a.x - planet.x, a.y - planet.y) - Math.hypot(b.x - planet.x, b.y - planet.y));
      const d = ds[0];
      return d ? { id: 'area-' + d.id, x: d.x, y: d.y, r: 2500, name: d.name + ' space', area: true } : null;
    };
    const n = 3 + ((r() * 3) | 0);
    offers.push({
      id: 'm' + nextId++, type: 'bounty', faction: 'pirate', count: n, progress: 0, align: 'good',
      title: `Bounty: ${n} pirate ships`, desc: `The local guard is paying for every pirate you blow out of the sky. Destroy ${n} pirate ships anywhere.`,
      reward: n * (140 + tier * 40), karma: 10, area: areaOf('clan'),
    });
    const ip = pickInvasionPlanet(planet.x, planet.y, r, planet.id);
    if (ip) { const inv = invasionAt(ip, r); inv.align = 'either'; offers.push(inv); }
    // warlord bounty: nearest pirate clan whose warlord is still alive
    const clans = Domains.near(planet.x, planet.y, 70000).filter((d) => d.kind === 'clan' && Domains.warlordAlive(d) && !active().some((x) => x.domainId === d.id));
    clans.sort((a, b) => Math.hypot(a.x - planet.x, a.y - planet.y) - Math.hypot(b.x - planet.x, b.y - planet.y));
    if (clans[0]) {
      const d = clans[0], cap = Domains.capital(d);
      if (cap) offers.push({
        id: 'm' + nextId++, type: 'warlord', faction: 'warlord', domainId: d.id, count: 1, progress: 0, align: 'good',
        planet: { id: cap.id, x: cap.x, y: cap.y, r: cap.r, name: cap.name, type: cap.type },
        title: `Bounty: Warlord ${d.warlord}`,
        desc: `${d.warlord} rules the ${d.name} from ${cap.name}. Destroy the warlord's flagship (it flies with escorts and fires a 3-way spread).`,
        reward: 2500 + tier * 700, karma: 15,
      });
    }
    if (r() < 0.75) { const a = assault(planet.x, planet.y, r, 'The spaceport security chief'); if (a) offers.push(a); }
    const t = 3 + ((r() * 3) | 0);
    offers.push({
      id: 'm' + nextId++, type: 'raid', faction: 'trader', count: t, progress: 0, align: 'evil',
      title: `Raid: ${t} trade ships`, desc: `A pirate captain wants the trade lanes bled dry. Destroy ${t} trader ships. Pays well — no questions asked.`,
      reward: t * (190 + tier * 50), karma: -15, area: areaOf('guild'),
    });
    for (const o of offers) { o.source = o.source || `Mission board · ${planet.name}`; o.giver = o.giver || (o.align === 'evil' ? 'A pirate contact' : 'The spaceport board'); reg(o); }
    offerCache.set(planet.id, { t: performance.now(), offers });
    return offers;
  }

  function accept(m) {
    if (active().length >= maxActive()) return { ok: false, msg: `You can only run ${maxActive()} missions at once.` };
    if (active().some((x) => x.id === m.id)) return { ok: false, msg: 'Already accepted.' };
    delete m.expires; gone.add(m.id);
    P.data.leads = (P.data.leads || []).filter((x) => x.id !== m.id);
    active().push(m);
    if (m.type === 'invasion') P.recordScan(m.planet, 0); // you now know where it is
    P.save();
    return { ok: true, msg: 'Mission accepted: ' + m.title };
  }
  function abandon(id) { P.data.missions = active().filter((m) => m.id !== id); P.save(); }

  function finish(m, side) {
    P.data.missions = active().filter((x) => x !== m);
    let credits, karma, label;
    if (m.type === 'invasion') {
      const good = side === 'native';
      credits = good ? m.rewardGood : m.rewardEvil; karma = good ? m.karmaGood : m.karmaEvil;
      label = good ? `Invasion repelled! The ${m.natives.name} reward you` : `${m.planet.name} has fallen. The ${m.invaders.name} pay you`;
      P.data.missionsDone[good ? 'good' : 'evil']++;
    } else {
      credits = m.reward; karma = m.karma;
      label = { bounty: 'Bounty complete', warlord: 'Warlord bounty claimed', raid: 'Raid complete', strike: 'Strike complete', courier: 'Delivery complete',
        smuggle: 'Drop made — payment wired', survey: 'Survey data sold', fetch: 'Delivered', assault: 'Outpost raided' }[m.type] || 'Mission complete';
      if (m.type === 'assault' && m.relic && window.Relics) { const x = Relics.add(m.relic); P.events.push({ text: `★ ${Relics.rarityOf(x).name} artifact: ${x.name} (${Relics.describe(x)})${x.active ? ' · attuned' : ' · attune it in Hold & Gear'}`, color: Relics.rarityOf(x).color, big: true }); }
      P.data.missionsDone[m.align === 'good' ? 'good' : 'evil']++;
    }
    const xp = window.Pilot ? Pilot.gain(50 + credits * 0.04, `Mission: ${m.title}`, m.planet) : 0;
    credits = Math.round(credits * (window.Pilot ? Pilot.creditMult() : 1) * (window.Relics ? Relics.mult('credits') : 1)); // pilot level + artifact bonus
    P.data.credits += credits; if (window.Sfx) Sfx.play('mission');
    P.events.push({ text: `${label}: +${credits.toLocaleString()} cr${xp ? ` · +${xp} XP` : ''}`, color: '#ffd24a', big: true });
    P.adjustKarma(karma, m.type === 'invasion' ? (side === 'native' ? 'Defended the innocent' : 'Helped an invasion') : ({ bounty: 'Cleaned up the trade lanes', warlord: 'Brought down a warlord', raid: 'Raided honest traders', strike: 'Attacked Accord patrols',
      courier: 'Delivered honest cargo', smuggle: 'Smuggled illegal cargo', survey: 'Charted new space', fetch: 'Helped someone in need', assault: 'Broke a raider outpost' }[m.type]));
    P.save();
    return credits;
  }

  // called by the game when a ship is destroyed by the player
  function onKill(faction, npc) {
    for (const m of active().slice()) {
      if (m.type === 'warlord' && faction === 'warlord' && npc && npc.domain === m.domainId) { finish(m); continue; }
      if ((m.type === 'bounty' || m.type === 'raid' || m.type === 'strike') && m.faction === faction) {
        m.progress++;
        if (m.progress >= m.count) finish(m);
        else P.events.push({ text: `${m.title}: ${m.progress}/${m.count}`, color: '#ffd24a' });
      }
    }
    P.save();
  }

  // landing somewhere: deliveries, drops, surveys and fetch hand-ins. Returns messages for the landing screen.
  function onLand(planet) {
    const notes = [];
    for (const m of active().slice()) {
      if (!m.planet || m.planet.id !== planet.id) continue;
      if (m.type === 'courier' || m.type === 'smuggle' || m.type === 'survey') { const c = finish(m); notes.push(`${m.title} — done, +${c.toLocaleString()} cr.`); }
      else if (m.type === 'fetch') {
        const have = P.data.cargo[m.res] || 0;
        if (have >= m.count) { P.removeCargo(m.res, m.count); const c = finish(m); notes.push(`Handed over ${m.count} ${window.Planets.RESOURCES[m.res].name} — +${c.toLocaleString()} cr.`); }
        else notes.push(`${m.giver} still needs ${m.count} ${window.Planets.RESOURCES[m.res].name} (you have ${have}).`);
      }
    }
    return notes;
  }
  function onScan(planet) {
    for (const m of active().slice()) if (m.type === 'survey' && m.planet.id === planet.id) { finish(m); return true; }
    return false;
  }

  // random distress calls create invasion missions on their own
  function distressCall(x, y) {
    if (active().length >= maxActive() || active().some((m) => m.type === 'invasion')) return null;
    const r = mulberry32((Math.random() * 1e9) | 0);
    const p = pickInvasionPlanet(x, y, r, null);
    if (!p) return null;
    const m = invasionAt(p, r); m.align = 'either'; m.source = 'distress';
    accept(m);
    return m;
  }

  // where a mission points you (planet or area), or null
  function location(m) {
    if (m.planet) return { id: m.planet.id, x: m.planet.x, y: m.planet.y, r: m.planet.r, name: m.planet.name };
    if (m.area) return m.area;
    return null;
  }
  const targetFor = (planetId) => active().find((m) => m.planet && m.planet.id === planetId) || null;

  const invasionFor = (planetId) => active().find((m) => m.type === 'invasion' && m.planetId === planetId) || null;
  const assaultFor = (planetId) => active().find((m) => m.type === 'assault' && m.planet && m.planet.id === planetId) || null;
  const wants = (faction) => active().some((m) => m.faction === faction);

  function summary(m) {
    if (m.type === 'invasion') {
      const s = `${(Math.hypot(m.planet.x, m.planet.y) / 1000).toFixed(0)}k · sector ${Math.floor(m.planet.x / CHUNK)}:${Math.floor(m.planet.y / CHUNK)}`;
      return `${m.title} — land and pick a side (${s})`;
    }
    if (m.type === 'warlord') return `${m.title} — near ${m.planet.name}`;
    if (m.type === 'courier' || m.type === 'smuggle') return `${m.title} — land at ${m.planet.name}`;
    if (m.type === 'survey') return `Survey — scan or land at ${m.planet.name}`;
    if (m.type === 'assault') return `${m.title} ${'☠'.repeat(m.diff)} — land and storm the outpost`;
    if (m.type === 'fetch') return `${m.title} (have ${Math.min(m.count, P.data.cargo[m.res] || 0)}/${m.count})`;
    return `${m.title} — ${m.progress}/${m.count}`;
  }

  window.Missions = { network, vendorJob, nativeRequest, hailJob, leads, addLead, dismiss, offer, onLand, onScan, location, targetFor, init, offersFor, accept, abandon, finish, onKill, distressCall, invasionFor, assaultFor, wants, summary, active, get MAX_ACTIVE() { return maxActive(); } };
})();
