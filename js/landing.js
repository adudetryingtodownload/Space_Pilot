// landing.js — the screen you see after landing: planet info, market, shops, explore, take off.
(function () {
  'use strict';
  const { RESOURCES, HAZARDS, ITEMS, SHOPS } = window.Planets;
  const { PLANET_TYPES } = window.World;
  const P = window.Profile;

  const root = document.getElementById('landing');
  let planet = null, det = null, tab = 'overview', msg = '', cb = {}, lastTab = null;

  function gearName(g) { return ITEMS[g].name; }
  const tick = (ok) => `<span class="${ok ? 'ok' : 'bad'}">${ok ? '✔' : '✖'}</span>`;

  // =================== space stations: bar & upgrade center ===================
  const PATRON_KINDS = ['greenman', 'reptoid', 'mantis', 'cyclops', 'crab', 'jelly', 'moth', 'mutant', 'beetle', 'puffer', 'drone', 'yeti', 'voidray', 'eel'];
  const INTROS = ['*slides a glass across the bar*', '*eyes you from under a hood*', '*clicks its mandibles thoughtfully*', '*hums a tune from a world you have never heard of*', '*is on its third drink and very talkative*', '*taps a datapad nervously*', '*laughs a little too loudly*'];
  const TEASE = {
    treasure: ['A smuggler I knew buried a stash before the patrols got him. I know where.', 'There is a cache out there with nobody left to claim it. Interested?'],
    boss: ['I saw a warship the size of a moon parked over a planet. Nobody comes back from it.', 'There is a world held by a monster of a ship. Big risk, big bounty.'],
    cave: ['Miners found a cave and something in it ate them. Its hoard is still there.', 'I know a cave where a beast sleeps on a pile of treasure.'],
    city: ['There is an advanced city whose trainers teach things you cannot buy.', 'Want to get better? I know a city full of masters.'],
    ruins: ['Ancient ruins, never dug up. I have the coordinates.', 'My grandfather charted ruins nobody has looted. I could share.'],
  };
  const GOSSIP = ['They say the deeper you go, the stranger the worlds get.', 'Pirates have been bold lately. Watch your six.', 'I once saw a planet that was alive. Never again.', 'Stations further out sell gear you will never see near Haven.', 'Buy the Phase Rounds if you ever find a station that sells them. Trust me.'];
  const portraits = new Map();
  function portrait(look) {
    const key = look.kind + ':' + look.seed;
    if (portraits.has(key)) return portraits.get(key);
    let url = '';
    try {
      const c = document.createElement('canvas'); c.width = 96; c.height = 96;
      const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
      if (window.CodeAlien && CodeAlien.has(look.kind)) CodeAlien.draw(x, { sp: { look }, atkT: 0, hurt: 0, flip: 1 }, 48, 90, 0.75, 1.3);
      url = c.toDataURL();
    } catch (e) {}
    portraits.set(key, url); return url;
  }
  function barPatrons() {
    const { hash2, mulberry32 } = window.World, bucket = Math.floor(Date.now() / (20 * 60 * 1000)), tier = det.tier || 1;
    const r = mulberry32(hash2(planet.x | 0, planet.y | 0, bucket * 31 + 999)), seed = window.GAME ? GAME.CFG.seed : 1337;
    const near = window.GAME ? GAME.universe.planetsNear(planet.x, planet.y, 24000 + tier * 4000).filter((p) => !p.station && p.id !== '0:0') : [];
    near.sort((a, b) => Math.hypot(a.x - planet.x, a.y - planet.y) - Math.hypot(b.x - planet.x, b.y - planet.y));
    const fits = {
      treasure: (p) => !P.data.treasures[p.id],
      boss: (p) => !!(window.GAME && GAME.guardedBy(p)),
      cave: (p) => { const d = Planets.details(p, seed); return d.cave && !P.data.cavesCleared[p.id]; },
      city: (p) => { const d = Planets.details(p, seed); return d.civ && d.civ.tier === 'city'; },
      ruins: (p) => { const d = Planets.details(p, seed); return d.ruins && !P.data.looted[p.id] && !(d.ruins.unique && P.data.uniques[d.ruins.unique]); },
    };
    const out = [], used = new Set();
    for (let i = 0; i < 3 + Math.min(2, tier - 1); i++) {
      const kind = PATRON_KINDS[(r() * PATRON_KINDS.length) | 0], sp = Planets.makeSpecies(r, false, null, { kind });
      const roll = r(), type = roll < 0.32 ? 'treasure' : roll < 0.5 ? 'boss' : roll < 0.66 ? 'cave' : roll < 0.8 ? 'city' : roll < 0.93 ? 'ruins' : 'gossip';
      let target = null;
      if (type !== 'gossip') { const c = near.filter((p) => !used.has(p.id) && fits[type](p)); if (c.length) target = c[Math.min(c.length - 1, (r() * Math.min(8, c.length)) | 0)]; }
      if (target) used.add(target.id);
      const t = target ? type : 'gossip';
      const price = Math.round((60 + 55 * tier + (t === 'treasure' ? 90 : t === 'boss' ? 40 : 0)) * (0.8 + r() * 0.5) / 10) * 10;
      out.push({ i, sp, type: t, target, price, intro: INTROS[(r() * INTROS.length) | 0], tease: t === 'gossip' ? GOSSIP[(r() * GOSSIP.length) | 0] : TEASE[t][(r() * TEASE[t].length) | 0],
        key: planet.id + ':' + bucket + ':' + i, seed: (r() * 1e9) | 0 });
    }
    return out;
  }
  function reveal(p) {
    const T = p.target, d = (Math.hypot(T.x - planet.x, T.y - planet.y) / 1000).toFixed(1), sec = `sector ${Math.floor(T.x / 3000)}:${Math.floor(T.y / 3000)}`;
    return { treasure: `“It's buried on <b>${T.name}</b>, ${d}k from here (${sec}). Land and look for the X.”`,
      boss: `“<b>${T.name}</b>, ${d}k out (${sec}). Bring every gun you own.”`,
      cave: `“The cave is on <b>${T.name}</b>, ${d}k away (${sec}).”`,
      city: `“Look for the city on <b>${T.name}</b>, ${d}k from here (${sec}).”`,
      ruins: `“The ruins are on <b>${T.name}</b>, ${d}k out (${sec}).”` }[p.type];
  }
  function barTab() {
    const pats = barPatrons();
    let h = `<h3>🍸 The bar at ${planet.name}</h3><p class="muted">Travelers from all over pass through. Buy someone a drink and they might tell you something useful. (New faces every 20 minutes.)</p><div class="cards">`;
    for (const p of pats) {
      const bought = !!P.data.barTips[p.key], img = portrait(p.sp.look);
      h += `<div class="card"><h4>${img ? `<img src="${img}" style="width:64px;height:64px;image-rendering:pixelated;vertical-align:middle;margin-right:6px">` : ''}${p.sp.name} <span class="muted small">${p.sp.kindLabel || ''}</span></h4>
        <p><span class="muted">${p.intro}</span><br>“${p.tease}”</p>`
        + (p.type === 'gossip' ? '' : bought ? `<p>${reveal(p)}</p><button data-a="tipmark" data-k="${p.i}">Mark course</button>` : `<button data-a="tip" data-k="${p.i}">Buy a drink · ${p.price} cr</button>`) + '</div>';
    }
    return h + '</div>';
  }
  function buyTip(i, markOnly) {
    const p = barPatrons()[+i]; if (!p || !p.target) return '';
    if (!markOnly) {
      if (P.data.barTips[p.key]) return '';
      if (P.data.credits < p.price) return 'Not enough credits for a drink.';
      P.data.credits -= p.price; P.data.barTips[p.key] = true;
      const keys = Object.keys(P.data.barTips); if (keys.length > 150) for (const k of keys.slice(0, 50)) delete P.data.barTips[k];
      if (p.type === 'treasure') P.data.treasures[p.target.id] = { tier: det.tier || 1, from: p.sp.name, found: false, seed: p.seed };
      P.recordScan(p.target, 1);
      Sfx.play('coins');
    }
    if (window.GAME) GAME.waypoint = { id: p.target.id, x: p.target.x, y: p.target.y, r: p.target.r, name: p.target.name };
    P.save();
    return `${p.sp.name} tells you about ${p.target.name}. Course marked.`;
  }
  function upgradesTab() {
    const M = Planets.MODS, tier = det.tier || 1;
    let h = `<h3>🔧 Upgrade Center <span class="muted">Tier ${tier}</span></h3><p class="muted">Permanent mods for your ship and your pilot weapons. This station can install up to level ${tier}. Stations farther from Haven install higher levels and rarer mods.</p>`;
    for (const [grp, title] of [['ship', '🚀 Ship mods'], ['pilot', '🔫 Pilot weapon mods (all your guns)']]) {
      h += `<h3>${title}</h3><div class="cards">`;
      for (const k of Object.keys(M).filter((q) => M[q].group === grp)) {
        const m = M[k], lv = P.mod(k), maxHere = Math.min(m.max, tier), locked = (m.minTier || 1) > tier, cost = P.modCost(k);
        h += `<div class="card"><h4>${m.name} <span style="color:#ffd24a">${'★'.repeat(lv)}</span><span style="color:#3a4a6a">${'★'.repeat(m.max - lv)}</span></h4><p>${m.per}${m.max > 1 ? ' per level' : ''}.</p>`
          + (lv >= m.max ? '<span class="tag">Maxed</span>' : locked ? `<span class="tag">Only Tier ${m.minTier}+ stations</span>` : lv >= maxHere ? `<span class="tag">Level ${lv + 1} needs a Tier ${lv + 1} station</span>` : `<button data-a="mod" data-k="${k}">Install level ${lv + 1} · ${cost.toLocaleString()} cr</button>`) + '</div>';
      }
      h += '</div>';
    }
    return h;
  }
  function stationOverview() {
    return territoryLine() + `<p>🛰 <b>${planet.name}</b> is a Tier ${det.tier || 1} space station: a crossroads for traders, drifters and worse.</p>
      <ul><li>🍸 <b>Bar</b>: patrons sell tips about hidden stashes, boss worlds, caves, cities and ruins.</li>
      <li>🔧 <b>Upgrade Center</b>: permanent ship and pilot weapon mods, up to level ${det.tier || 1} here.</li>
      <li>Every shop, a market and a mission board. Stock is better the farther you are from Haven.</li></ul>`;
  }

  function civLine() {
    let h = '';
    if (det.civ) {
      const c = det.civ, SK = window.Planets.SKILLS, q = (P.data.cityQuests || {})[planet.id];
      h += `<p class="civ" style="border-left:3px solid #7fe8ff;padding:6px 10px;background:rgba(127,232,255,0.07)">${c.tier === 'city' ? '🏙 <b>Advanced city</b>' : '🏘 <b>Town</b>'}: ${c.name}. The ${c.people.name} live here. Their trainer teaches <b>${c.skills.map((k) => SK[k].name).join('</b> and <b>')}</b>${q && q.status === 'active' ? '; you have a quest from their elder' : '; their elder may have a quest'}. Explore the surface to visit.</p>`;
    }
    if (det.cave) {
      const done = P.data.cavesCleared[planet.id];
      h += `<p class="civ" style="border-left:3px solid #ffb08a;padding:6px 10px;background:rgba(255,176,138,0.07)">🕳 <b>${det.cave.name}</b> ${'☠'.repeat(det.cave.diff)}: ${done ? 'its lord is dead; ore and stragglers remain.' : 'a cave with something big living inside. Its hoard holds rare gear.'}</p>`;
    }
    return h;
  }
  function invasionBanner() {
    const ra = Missions.assaultFor(planet.id);
    if (ra) return `<div class="invasion"><h3>🏴 Raid target: ${ra.faction.name} outpost ${'☠'.repeat(ra.diff)}</h3>
      <p>Land, wipe out the garrison and turrets, then crack the vault for a rare artifact. Reward <b>${ra.reward.toLocaleString()} cr</b> + the artifact.${ra.diff >= 4 ? ' <b style="color:#ff8a7a">Heavily defended. Bring armor and your best gun.</b>' : ''}</p>
      <div class="sides"><button class="evil" data-a="side" data-k="raid">Storm the outpost</button></div></div>`;
    const m = Missions.invasionFor(planet.id);
    if (!m) return '';
    return `<div class="invasion">
      <h3>⚔ Invasion in progress</h3>
      <p>The <b style="color:hsl(${m.natives.hue},70%,60%)">${m.natives.name}</b> are fighting off <b style="color:hsl(${m.invaders.hue},70%,60%)">${m.invaders.name}</b> invaders. Whose side are you on?</p>
      <div class="sides">
        <button class="good" data-a="side" data-k="native">Defend the ${m.natives.name}<small>+${m.rewardGood} cr · +${m.karmaGood} Good</small></button>
        <button class="evil" data-a="side" data-k="invader">Join the ${m.invaders.name}<small>+${m.rewardEvil} cr · ${Math.abs(m.karmaEvil)} Evil</small></button>
      </div></div>`;
  }

  function missionsTab() {
    let h = '<h3>Active missions</h3>';
    const act = Missions.active();
    h += act.length ? '<ul class="mlist">' + act.map((m) => `<li><span>${Missions.summary(m)}</span><span>${Missions.location(m) ? `<button data-a="mwp" data-k="${m.id}">➤ Mark for travel</button>` : ''}<button data-a="abandon" data-k="${m.id}">Abandon</button></span></li>`).join('') + '</ul>'
      : '<p class="muted">None.</p>';
    const offers = Missions.offersFor(planet);
    const card = (m) => jobCard(m);
    const good = offers.filter((m) => m.align !== 'evil'), evil = offers.filter((m) => m.align === 'evil');
    h += '<h3>Mission board</h3>' + (good.length ? '<div class="cards">' + good.map(card).join('') + '</div>' : '<p class="muted">Nothing posted right now.</p>');
    h += '<p class="muted small">Press L in space to open your Mission Log — more contracts come over the comm network, from vendors and from ships you hail.</p>';
    h += '<h3 class="bad">Shady contacts</h3>' + (evil.length ? '<div class="cards">' + evil.map(card).join('') + '</div>' : '<p class="muted">Nobody shady around.</p>');
    return h;
  }

  // a job card (vendor, natives, board) with Accept + Save for later
  function jobCard(m, heading) {
    const reward = m.type === 'invasion' ? `Pays ${m.rewardGood}–${m.rewardEvil} cr depending on side` : `Reward ${m.reward.toLocaleString()} cr · ${m.karma > 0 ? '+' + m.karma + ' Good' : Math.abs(m.karma) + ' Evil'}`;
    const saved = Missions.leads().some((x) => x.id === m.id);
    return `<div class="card jobcard ${m.align === 'evil' ? 'shady' : ''}">${heading ? `<p class="muted small">${heading}</p>` : ''}<h4>${m.title}</h4><p>${m.desc}</p><p class="muted small">${reward}</p>
      <button data-a="accept" data-k="${m.id}">Accept</button>${saved ? '<span class="tag">Saved to log</span>' : `<button data-a="savejob" data-k="${m.id}">Save for later</button>`}</div>`;
  }
  function vendorBlock(shopName) {
    if (!det.spaceport) return '';
    const m = Missions.vendorJob(planet, shopName, det);
    return m ? `<h3>💬 The vendor has a job for you</h3><div class="cards">${jobCard(m, 'Offered by ' + m.giver)}</div>` : '';
  }

  function economyLine() {
    if (!det.economy) return '';
    const E = Planets.ECONOMIES[det.economy], nm = (k) => Icons.dot(k, 16) + RESOURCES[k].name;
    return `<p class="econ"><b>${E.name} economy.</b> ${E.produces.length ? `Sells cheap: ${E.produces.map(nm).join(', ')}.` : 'Makes little of its own.'} <span class="ok">Pays well for: ${E.wants.map(nm).join(', ')}.</span></p>`;
  }
  function territoryLine() {
    const d = Domains.at(planet.x, planet.y);
    if (!d) return '<p class="muted">Unclaimed world — no power controls this space.</p>';
    const rel = Domains.relation(d), cap = Domains.capital(d);
    return `<p class="territory">Territory of the <b style="color:${d.color}">${d.name}</b> (${Domains.KINDS[d.kind].label}${cap && cap.id === planet.id ? ', capital world' : ''}) — <span style="color:${rel.color}">${rel.text} toward you</span>.
      <span class="muted">${Domains.KINDS[d.kind].desc}</span></p>`;
  }

  function overview() {
    const missing = P.missingGear(det.gearNeeded);
    let h = invasionBanner() + territoryLine() + economyLine() + civLine();
    const nat = Missions.nativeRequest(planet, det);
    if (nat) h += `<h3>🛖 A request from the natives</h3><div class="cards">${jobCard(nat, nat.giver + ' approach your ship')}</div>`;
    if (missing.length) h += `<p class="warn">⚠ Missing ${missing.map(gearName).join(', ')}. You can still go out, but you'll take damage every second.</p>`;
    return h + PlanetInfo.sections(planet, det);
  }

  // ---------- home base (Haven only) ----------
  function base() {
    const risk = P.atRisk();
    let h = `<div class="homesave">✔ <b>Ship saved at your home base.</b> If you're destroyed anywhere, you'll be rebuilt here with exactly this ship, gear and cargo.
      Anything you pick up after leaving is <b>at risk</b> until you dock here again. Items in base storage are always safe.</div>`;
    // storage
    const RES = Object.keys(RESOURCES);
    const shipRes = RES.filter((k) => P.data.cargo[k]), baseRes = RES.filter((k) => P.data.storage.cargo[k]);
    h += '<h3>Storage</h3><div class="two">';
    h += `<div><h4>Ship hold <span class="muted">${P.cargoUsed()}/${P.cargoCap()}</span></h4>` + (shipRes.length || P.data.artifacts.length ? '<ul class="mlist">' +
      shipRes.map((k) => `<li><span>${Icons.dot(k)}${P.data.cargo[k]} × ${RESOURCES[k].name}</span><button data-a="store" data-k="${k}">Store →</button></li>`).join('') +
      P.data.artifacts.map((a, i) => `<li><span>${a.unique ? '★ ' : ''}${a.name}</span><button data-a="storeart" data-k="${i}">Store →</button></li>`).join('') + '</ul>' : '<p class="muted">Empty.</p>') + '</div>';
    h += `<div><h4>Base storage</h4>` + (baseRes.length || P.data.storage.artifacts.length ? '<ul class="mlist">' +
      baseRes.map((k) => `<li><span>${Icons.dot(k)}${P.data.storage.cargo[k]} × ${RESOURCES[k].name}</span><button data-a="load" data-k="${k}">← Load</button></li>`).join('') +
      P.data.storage.artifacts.map((a, i) => `<li><span>${a.unique ? '★ ' : ''}${a.name}</span><button data-a="loadart" data-k="${i}">← Load</button></li>`).join('') + '</ul>' : '<p class="muted">Empty. Stash valuables here so they can never be lost.</p>') + '</div>';
    h += '</div>';
    // hangar
    const btn = (k) => { const w = P.SHIP_WEAPONS[k]; return P.data[w.slot] === k ? `<span class="tag">${w.name} ✔</span>` : `<button data-a="equipship" data-k="${k}">${w.name}</button>`; };
    h += '<h3>Hangar — loadout</h3>';
    h += `<p>Guns: ${P.ownedShipWeapons('primary').map(btn).join(' ')}</p>`;
    h += `<p>Secondary: ${P.ownedShipWeapons('secondary').length ? P.ownedShipWeapons('secondary').map((k) => btn(k) + ` <span class="muted">×${P.data.ammo[P.SHIP_WEAPONS[k].ammo]}</span>`).join(' ') : '<span class="muted">none — buy missiles, torpedoes, mines or an EMP at the Shipyard</span>'}</p>`;
    h += `<p class="muted small">Shields Lv ${P.data.ship.shield || 0} · Point defense Lv ${P.data.ship.pointdef || 0} · Afterburner ${P.hasAfterburner() ? 'yes' : 'no'} · Warp drive ${P.data.ship.warpdrive ? 'Mk' + P.data.ship.warpdrive : 'none'} · Warp cells ${P.data.fuel || 0}/${P.fuelCap()}</p>`;
    // refinery
    const vc = (P.data.cargo.voidcrystal || 0) + (P.data.storage.cargo.voidcrystal || 0);
    h += `<h3>Refinery</h3><p>Turn <b style="color:${RESOURCES.voidcrystal.color}">Void Crystals</b> (rare — mined on far-off worlds) into warp cells: 2 crystals → 1 warp cell. You have ${vc} crystal${vc === 1 ? '' : 's'}.</p>
      <button data-a="refine" ${vc < 2 || (P.data.fuel || 0) >= P.fuelCap() ? 'class="poor"' : ''}>Refine 2 → 1 warp cell</button>`;
    // trophy room
    const trophies = P.data.artifacts.concat(P.data.storage.artifacts).filter((a) => a.unique || a.value >= 2000);
    const legends = Object.keys(window.Planets.UNIQUES).filter((u) => P.data.uniques[u]).map((u) => window.Planets.UNIQUES[u].name);
    h += `<h3>Trophy room</h3><p>${legends.length ? '★ ' + legends.join(' · ★ ') : '<span class="muted">No legendary finds yet.</span>'}</p>`;
    if (trophies.length) h += `<p class="muted small">Valuable pieces: ${trophies.map((a) => a.name).join(', ')}</p>`;
    if (risk.value) h += `<p class="warn">Unsaved changes: ${risk.items.join(', ')}</p>`;
    return h;
  }

  function hold() {
    const priceMod = det.spaceport ? det.priceMod : null;
    const t = P.title(), k = P.karma(), kills = P.data.kills;
    let h = `<h3>Pilot record</h3>
      <div class="record">
        <div><label>Reputation</label><b style="color:${t.color}">${t.name}</b> <span class="muted">(${k > 0 ? '+' : ''}${k})</span>
          <div class="karmabar"><i style="left:${(k + 100) / 2}%"></i></div><div class="kb-l"><span>Evil</span><span>Good</span></div></div>
        <div><label>Ships destroyed</label>${Object.keys(kills).length ? Object.entries(kills).map(([f, n]) => `${n} ${f}`).join(' · ') : 'none'}</div>
        <div><label>Missions</label>${P.data.missionsDone.good} good · ${P.data.missionsDone.evil} evil</div>
        <div><label>Pilot rating</label><span class="muted">👍 ${P.data.playerRep.up} · 👎 ${P.data.playerRep.down} — other players rate you after meeting them (multiplayer, coming later)</span></div>
      </div>`;
    const pack = Object.entries(P.data.pack);
    if (pack.length) h += `<h3>Pilot pack <span class="muted">${P.packUsed()}/${P.packCap()}</span></h3><ul class="mlist">` + pack.map(([k, n]) => `<li><span>${Icons.dot(k)}${n} × ${RESOURCES[k].name}</span></li>`).join('') + `</ul><button data-a="loadpack">Load pack into ship hold</button>`;
    h += `<h3>Ship hold <span class="muted">${P.cargoUsed()}/${P.cargoCap()}</span></h3>`;
    const cargo = Object.entries(P.data.cargo);
    h += cargo.length ? '<ul>' + cargo.map(([k, n]) => `<li>${Icons.dot(k)}${n} × ${RESOURCES[k].name}</li>`).join('') + '</ul>'
      : '<p class="muted">Empty.</p>';
    const rel = window.Relics ? Relics.list() : [];
    h += `<h3>Rare artifacts <span class="muted">${Relics.attuned().length}/${Relics.MAX_ATTUNED} attuned</span></h3>`;
    if (!rel.length) h += '<p class="muted">None yet. Raid enemy outposts (mission boards) to recover artifacts that boost your stats. Tougher raids drop rarer ones.</p>';
    else h += '<div class="cards">' + rel.map((x) => { const rr = Relics.rarityOf(x); return `<div class="card" style="border-color:${rr.color}">
        <h4 style="color:${rr.color}">${x.active ? '◆ ' : ''}${x.name}</h4><p>${Relics.describe(x)}<br><span class="muted">${rr.name}${x.active ? ' · attuned' : ''}</span></p>
        <button data-a="attune" data-k="${x.id}">${x.active ? 'Unattune' : 'Attune'}</button>
        ${priceMod ? `<button data-a="sellrelic" data-k="${x.id}">Sell · ${Math.round(x.worth * priceMod).toLocaleString()} cr</button>` : ''}</div>`; }).join('') + '</div>';
    h += `<h3>Artifacts</h3>`;
    if (!P.data.artifacts.length) h += '<p class="muted">None yet. Ancient ruins hide artifacts — the farther from Haven, the more valuable.</p>';
    else h += '<div class="cards">' + P.data.artifacts.map((a, i) => `<div class="card ${a.unique ? 'legend' : ''}">
        <h4>${a.unique ? '★ ' : ''}${a.name}</h4><p>${a.desc}<br><span class="muted">Found on ${a.from}</span></p>
        ${priceMod ? `<button data-a="sellart" data-k="${i}">Sell · ${Math.round(a.value * priceMod).toLocaleString()} cr</button>` : `<span class="tag">Worth ~${a.value.toLocaleString()} cr · sell at a spaceport</span>`}
      </div>`).join('') + '</div>';
    h += '<h3>Ship loadout</h3><p>' + P.ownedShipWeapons('primary').concat(P.ownedShipWeapons('secondary')).map((k) => {
      const w = P.SHIP_WEAPONS[k];
      return P.data[w.slot] === k ? `<span class="tag">${Icons.html(k, 24)}${w.name} ✔</span>` : `<button data-a="equipship" data-k="${k}">${Icons.html(k, 24)}${w.name}</button>`;
    }).join(' ') + '</p>';
    h += '<h3>Pilot weapons (on foot)</h3><div class="cards">' + P.ownedWeapons().map((k) => {
      const w = P.WEAPONS[k], legend = !!window.Planets.UNIQUES[k];
      return `<div class="card ${legend ? 'legend' : ''}"><h4>${Icons.html(k, 40)}${legend ? '★ ' : ''}${w.name}</h4><p>Damage ${w.damage}${w.pellets > 1 ? ' × ' + w.pellets : ''} · ${(1 / w.cooldown).toFixed(1)} shots/s${w.pierce ? ' · pierces' : ''}${w.splash ? ' · explodes' : ''}</p>
        ${P.data.weapon === k ? '<span class="tag">Equipped</span>' : `<button data-a="equip" data-k="${k}">Equip</button>`}</div>`;
    }).join('') + '</div>';
    const found = P.foundGear();
    h += '<h3>Ancient gear</h3>';
    h += found.length ? '<div class="cards">' + found.filter((k) => !P.WEAPONS[k]).map((k) => {
      const it = P.itemInfo(k), legend = !!window.Planets.UNIQUES[k];
      return `<div class="card ${legend ? 'legend' : ''}"><h4>${Icons.html(k, 40)}${legend ? '★ ' : ''}${it.name}</h4><p>${it.desc}</p><span class="tag">Active</span></div>`;
    }).join('') + '</div>' : '<p class="muted">Nothing found yet.</p>';
    const nU = Object.keys(P.data.uniques).length, totalU = Object.keys(window.Planets.UNIQUES).length;
    h += `<p class="muted">One-of-a-kind finds: ${nU} / ${totalU}. Legends say they lie far beyond Haven.</p>`;
    return h;
  }

  function market() {
    let h = economyLine() + `<p class="muted">Cargo ${P.cargoUsed()} / ${P.cargoCap()}. Local resources and goods made here are cheap to buy; what this world wants sells for a lot.</p>`;
    h += '<table><tr><th>Resource</th><th>Have</th><th>Sell</th><th></th><th>Buy</th><th></th></tr>';
    const dom = Domains.at(planet.x, planet.y);
    for (const k of Object.keys(RESOURCES)) {
      const have = P.data.cargo[k] || 0, pr = { ...det.prices[k] };
      if (k === 'contraband') {
        if (dom && dom.kind === 'accord') { if (have) h += '<tr><td colspan="6" class="bad">Contraband can\'t be sold under Accord law. Try a pirate clan or independent world.</td></tr>'; continue; }
        if (dom && dom.kind === 'clan') pr.sell = Math.round(pr.sell * 1.5);
        det.prices[k].liveSell = pr.sell;
      }
      if (!have && pr.buy == null) continue;
      h += `<tr><td>${Icons.dot(k)}${RESOURCES[k].name}</td><td>${have}</td>
        <td>${pr.sell} cr</td>
        <td>${have ? `<button data-a="sell" data-k="${k}" data-n="1">Sell 1</button><button data-a="sell" data-k="${k}" data-n="999">All</button>` : ''}</td>
        <td>${pr.buy != null ? pr.buy + ' cr' : '—'}</td>
        <td>${pr.buy != null ? `<button data-a="buyres" data-k="${k}">Buy 1</button>` : ''}</td></tr>`;
    }
    h += '</table>';
    if (dom && (dom.kind === 'guild' || dom.kind === 'clan')) {
      const price = Math.round((dom.kind === 'guild' ? 1100 : 950) * det.priceMod);
      h += `<div class="fuelrow"><b style="color:#9fe0ff">Warp Cells</b> — ${dom.kind === 'guild' ? 'guild fuel depot' : 'black market'} · ${price} cr each · you have ${P.data.fuel || 0}/${P.fuelCap()}
        <button data-a="buyfuel" data-p="${price}">Buy 1</button></div>`;
    } else h += '<p class="muted small">Warp cells: only merchant guild depots and pirate black markets sell them.</p>';
    if (!P.cargoUsed()) h += '<p class="muted">Your hold is empty. Explore planets to harvest resources, then sell them where they\'re rare.</p>';
    if (P.data.artifacts.length) h += '<p>You\'re carrying artifacts — sell them from the <b>Hold &amp; Gear</b> tab.</p>';
    return h + vendorBlock('market');
  }

  const GROUPS = [['upgrade', 'Ship upgrades'], ['weapon', 'Guns (Space · switch with 1)'], ['secondary', 'Secondary weapons (F · switch with 2)'],
    ['ammo', 'Ammo'], ['defense', 'Defenses'], ['fleet', 'Fleet (G to form up)'], ['warp', 'Warp travel']];
  function itemCard(k) {
    const it = ITEMS[k];
    const stock = Planets.stockFor(planet, k), owned = P.status(k) === 'owned';
    if (!stock.sold && !owned && !(it.kind === 'ship' && P.data.ship[k])) return ''; // not sold at this shop
    const st = P.status(k), price = P.price(k, det.priceMod), lvlNow = it.kind === 'ship' ? (P.data.ship[k] || 0) : 0;
    let action;
    if (it.kind === 'ship' && st === 'buy' && (!stock.sold || lvlNow >= stock.maxLevel)) action = `<span class="tag">Lv ${lvlNow + 1} sold ${stock.nextAt ? Math.round(stock.nextAt / 1000) + 'k+' : 'farther'} from Haven</span>`;
    else if (st === 'max') action = `<span class="tag">${it.kind === 'ammo' ? 'Full' : 'Max level'}</span>`;
    else if (st === 'owned') {
      if (it.kind === 'weapon') action = P.data.weapon === k ? '<span class="tag">Equipped</span>' : `<button data-a="equip" data-k="${k}">Equip</button>`;
      else if (it.kind === 'shipweapon') { const w = P.SHIP_WEAPONS[k]; action = P.data[w.slot] === k ? '<span class="tag">Equipped</span>' : `<button data-a="equipship" data-k="${k}">Equip</button>`; }
      else action = '<span class="tag">Owned</span>';
    } else action = `<button data-a="buy" data-k="${k}" ${P.data.credits < price ? 'class="poor"' : ''}>Buy · ${price} cr</button>`;
    let lvl = k === 'shipscan' ? ` <span class="muted">Installed: Mk${P.scannerLevel()}</span>`
      : it.kind === 'ship' ? ` <span class="muted">Lv ${P.data.ship[k] || 0}/${it.max}</span>` : '';
    if (it.kind === 'ammo') lvl = ` <span class="muted">${P.data.ammo[it.ammo] || 0}/${P.AMMO_CAP[it.ammo]}</span>`;
    if (it.kind === 'wingman') { const fl = P.data.fleet || []; lvl = ` <span class="muted">${fl.length}/${it.max}</span>`; if (fl.length) it.descNow = it.desc + ' <br><span class="ok">Your fleet: ' + fl.map((w) => `${w.name} (${P.SHIP_MODELS[w.model].name}${w.down ? ', down' : ''})`).join(', ') + '</span>'; }
    const ico = Icons.has(k) ? Icons.html(k, 40) : it.kind === 'ammo' ? Icons.html(it.ammo, 40) : '';
    const wimg = it.kind === 'wingman' ? '<img class="wingimg" src="assets/ships/ship_2.png" alt="">' : '';
    return `<div class="card"><h4>${ico}${wimg}${it.name}${lvl}</h4><p>${it.descNow || it.desc}</p>${action}</div>`;
  }

  function shop(name) {
    if (name === 'shipyard') {
      let h = '';
      for (const [g, label] of GROUPS) {
        const keys = Object.keys(ITEMS).filter((k) => ITEMS[k].shop === 'shipyard' && (ITEMS[k].group || 'upgrade') === g);
        if (keys.length) h += `<h3>${label}</h3><div class="cards">${keys.map(itemCard).join('')}</div>`;
      }
      return h + vendorBlock('shipyard');
    }
    let h = '<div class="cards">';
    if (name === 'armory') {
      h += `<div class="card"><h4>${Icons.html('blaster', 40)}Blaster</h4><p>Your starting sidearm.</p>${P.data.weapon === 'blaster' ? '<span class="tag">Equipped</span>' : '<button data-a="equip" data-k="blaster">Equip</button>'}</div>`;
    }
    for (const k of Object.keys(ITEMS)) if (ITEMS[k].shop === name) h += itemCard(k);
    h += '</div>';
    if (name === 'armory' || name === 'outfitter') h += '<p class="muted small">Better gear is only sold at shops farther from Haven.</p>';
    return h + vendorBlock(name);
  }

  function render() {
    const isHome = planet.id === '0:0';
    const tabs = (isHome ? ['base'] : []).concat(['overview']).concat(det.station ? ['bar', 'upgrades'] : []).concat(det.spaceport ? det.shops.concat(['missions']) : []).concat(['hold']);
    const hull = P.hull(), maxHull = P.maxHull(), free = planet.id === '0:0';
    const repair = hull < maxHull ? (det.spaceport
      ? `<button class="big" data-a="repair">Repair hull ${Math.round(hull)}/${maxHull} · ${free ? 'free at Haven' : P.repairCost() + ' cr'}</button>`
      : `<p class="muted small">Hull ${Math.round(hull)}/${maxHull} — repairs need a spaceport</p>`) : '';
    const inv = Missions.invasionFor(planet.id);
    const type = PLANET_TYPES[planet.type];
    const missing = P.missingGear(det.gearNeeded);
    // keep the scroll position when re-drawing the same tab (e.g. after buying something)
    const oldC = root.querySelector('.content'), oldW = root.querySelector('.ld-wrap');
    const keep = lastTab === tab && !root.classList.contains('hidden') ? { c: oldC ? oldC.scrollTop : 0, w: oldW ? oldW.scrollTop : 0 } : null;
    lastTab = tab;
    const content = tab === 'base' ? base() : tab === 'overview' ? (det.station ? stationOverview() : overview()) : tab === 'bar' ? barTab() : tab === 'upgrades' ? upgradesTab() : tab === 'market' ? market() : tab === 'hold' ? hold() : tab === 'missions' ? missionsTab() : shop(tab);
    root.innerHTML = `
      <div class="ld-wrap">
        <div class="ld-left">
          <img src="assets/planets/${Planets.art(planet)}.png" alt="">
          <h1>${planet.name}</h1>
          <p class="ptype" style="color:${type.color}">${type.label}</p>
          <p class="muted">${det.station ? `Space station · Tier ${det.tier}` : det.spaceport ? 'Spaceport' : 'Wild landing site'}</p>
          <div class="wallet"><div><label>Credits</label><b>${P.data.credits}</b></div><div><label>Cargo</label><b>${P.cargoUsed()}/${P.cargoCap()}</b></div></div>
          ${repair}
          ${det.station ? '<p class="muted">🛰 Docked</p>' : inv ? '<button class="big go" data-a="tab" data-k="overview">⚔ Choose a side (Overview)</button>' : `<button class="big go" data-a="explore">${missing.length ? '⚠ ' : ''}Explore surface</button>`}
          <button class="big" data-a="takeoff">Back to the helm (E)</button>
        </div>
        <div class="ld-right">
          <nav>${tabs.map((t) => `<button data-a="tab" data-k="${t}" class="${t === tab ? 'on' : ''}">${t === 'base' ? '🏠 Home Base' : t === 'overview' ? 'Overview' : t === 'hold' ? 'Hold & Gear' : t === 'missions' ? 'Missions' : t === 'bar' ? '🍸 Bar' : t === 'upgrades' ? '🔧 Upgrades' : SHOPS[t]}</button>`).join('')}</nav>
          <div class="msg">${msg}</div>
          <div class="content">${content}</div>
        </div>
      </div>`;
    if (keep) { const c = root.querySelector('.content'), w = root.querySelector('.ld-wrap'); if (c) c.scrollTop = keep.c; if (w) w.scrollTop = keep.w; }
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a, k = b.dataset.k;
    msg = ''; Sfx.play('click');
    if (a === 'tab') tab = k;
    if (a === 'takeoff') { Sfx.play('close'); close(); cb.onTakeoff && cb.onTakeoff(); return; }
    if (a === 'explore') { close(); cb.onExplore && cb.onExplore(); return; }
    if (a === 'side') { close(); cb.onExplore && cb.onExplore(k === 'raid' ? null : k); return; }
    if (a === 'attune') msg = Relics.toggle(k);
    if (a === 'sellrelic') { const x = Relics.list().find((q) => q.id === k); const nm = x && x.name; const v = Relics.sell(k, det.priceMod); msg = `Sold ${nm} for ${v.toLocaleString()} cr.`; }
    if (a === 'repair') {
      const cost = planet.id === '0:0' ? 0 : P.repairCost();
      if (P.data.credits < cost) msg = 'Not enough credits for repairs.';
      else { P.data.credits -= cost; P.setHull(P.maxHull()); P.save(); msg = 'Hull repaired.'; }
    }
    if (a === 'tip' || a === 'tipmark') msg = buyTip(k, a === 'tipmark');
    if (a === 'mod') {
      const cost = P.modCost(k);
      if (P.data.credits < cost) msg = 'Not enough credits.';
      else { P.data.credits -= cost; P.installMod(k); if (window.GAME && GAME.applyShipUpgrades) GAME.applyShipUpgrades(); Sfx.play('buy'); msg = `Installed ${Planets.MODS[k].name} level ${P.mod(k)}.`; }
    }
    if (a === 'accept') {
      const m = Missions.offer(k);
      if (m) { const r = Missions.accept(m); msg = r.msg; if (r.ok) cb.onAccept && cb.onAccept(m); if (r.ok && Missions.location(m)) msg += ' Course marked on your map.'; }
    }
    if (a === 'loadpack') { const m = P.loadPack(); msg = m ? `Loaded ${m} into the ship hold.` : 'Ship hold is full.'; }
    if (a === 'savejob') { const m = Missions.offer(k); if (m) { Missions.addLead(m); msg = 'Saved to your Mission Log (L) for 30 minutes.'; } }
    if (a === 'abandon') { Missions.abandon(k); msg = 'Mission abandoned.'; }
    if (a === 'mwp') { const m = Missions.active().find((x) => x.id === k); if (m) { cb.onAccept && cb.onAccept(m); msg = 'Course marked: ' + Missions.location(m).name + '.'; } }
    if (a === 'buy') { const sk = Planets.stockFor(planet, k), it = ITEMS[k]; const r = !sk.sold || (it.kind === 'ship' && (P.data.ship[k] || 0) >= sk.maxLevel) ? { ok: false, msg: 'Not sold here.' } : P.buy(k, det.priceMod); msg = r.msg; if (r.ok) { cb.onChange && cb.onChange(); if (planet.id === '0:0') P.saveHome(); } }
    if (a === 'equip') { P.equip(k); msg = 'Equipped ' + (P.WEAPONS[k].name) + '.'; }
    const atHome = planet.id === '0:0';
    if (a === 'equipship') { P.equipShip(k); msg = 'Equipped ' + P.SHIP_WEAPONS[k].name + '.'; if (atHome) P.saveHome(); }
    if (a === 'store') { const n = P.store(k, 9999); msg = `Stored ${n} ${RESOURCES[k].name}.`; P.saveHome(); }
    if (a === 'load') { const n = P.load(k, 9999); msg = n ? `Loaded ${n} ${RESOURCES[k].name}.` : 'Cargo hold is full.'; P.saveHome(); }
    if (a === 'storeart') { P.storeArtifact(+k); msg = 'Artifact stored safely.'; P.saveHome(); }
    if (a === 'loadart') { P.loadArtifact(+k); msg = 'Artifact loaded onto your ship.'; P.saveHome(); }
    if (a === 'refine') {
      if ((P.data.fuel || 0) >= P.fuelCap()) msg = 'Warp cell tank is full.';
      else {
        let need = 2; need -= P.removeCargo('voidcrystal', need);
        if (need > 0) { const st = P.data.storage.cargo.voidcrystal || 0; const t = Math.min(st, need); P.data.storage.cargo.voidcrystal = st - t; if (!P.data.storage.cargo.voidcrystal) delete P.data.storage.cargo.voidcrystal; need -= t; }
        if (need > 0) msg = 'You need 2 Void Crystals.';
        else { P.data.fuel = (P.data.fuel || 0) + 1; msg = 'Refined 1 warp cell.'; }
        P.saveHome();
      }
    }
    if (a === 'buyfuel') {
      const price = +b.dataset.p;
      if ((P.data.fuel || 0) >= P.fuelCap()) msg = 'Warp cell tank is full.';
      else if (P.data.credits < price) msg = 'Not enough credits.';
      else { P.data.credits -= price; P.data.fuel = (P.data.fuel || 0) + 1; P.save(); msg = 'Bought 1 warp cell.'; }
    }
    if (a === 'sellart') { const name = P.data.artifacts[+k].name; const v = P.sellArtifact(+k, det.priceMod); msg = `Sold ${name} for ${v.toLocaleString()} cr.`; }
    if (a === 'sell') {
      const unit = det.prices[k].liveSell || det.prices[k].sell;
      const n = P.removeCargo(k, +b.dataset.n);
      P.data.credits += n * unit; P.save();
      msg = `Sold ${n} ${RESOURCES[k].name} for ${n * unit} cr.`;
    }
    if (a === 'buyres') {
      const price = det.prices[k].buy;
      if (P.data.credits < price) msg = 'Not enough credits.';
      else if (!P.addCargo(k, 1)) msg = 'Cargo hold is full.';
      else { P.data.credits -= price; P.save(); msg = `Bought 1 ${RESOURCES[k].name}.`; }
    }
    if (/^(Purchased|Loaded|Bought|Sold|Refined|Hull repaired|Equipped)/.test(msg)) Sfx.play(/^Sold/.test(msg) ? 'coins' : 'buy');
    else if (/Not enough|Not sold|full|need/i.test(msg)) Sfx.play('error');
    render();
  });

  function open(p, d, callbacks, message) {
    planet = p; det = d; cb = callbacks || {}; msg = message || '';
    if (tab !== 'hold' && !(d.spaceport && (d.shops.includes(tab) || tab === 'missions'))) tab = 'overview';
    if (p.id === '0:0' && (tab === 'overview' || !message)) tab = 'base';
    if (Missions.invasionFor(p.id)) tab = 'overview';
    lastTab = null; render();
    root.classList.add('orbit-card'); root.classList.remove('hidden');
  }
  function close() { root.classList.add('hidden'); }
  function takeoff() { if (!isOpen()) return; Sfx.play('close'); close(); cb.onTakeoff && cb.onTakeoff(); }
  function isOpen() { return !root.classList.contains('hidden'); }

  function note(t) { msg = msg ? msg + ' · ' + t : t; if (isOpen()) render(); }
  window.Landing = { open, close, isOpen, note, takeoff };
})();
