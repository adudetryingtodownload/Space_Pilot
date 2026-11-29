// database.js — the Planet Database screen (P). Lists every planet you've scanned or visited.
// What you can see about each planet depends on the scanner Mk used, or whether you've landed there.
(function () {
  'use strict';
  const { RESOURCES, HAZARDS, ITEMS, SHOPS } = window.Planets;
  const { PLANET_TYPES, CHUNK } = window.World;
  const P = window.Profile;

  const root = document.getElementById('database');
  let ctx = null, selected = null;

  const lockedNote = (mk) => `<p class="muted locked">Locked — needs Planet Scanner Mk${mk}, or land here.</p>`;

  // Shared by the database and the landing screen: shows only what the player actually knows.
  window.PlanetInfo = {
    sections(p, det) {
      const v = P.view(p, det);
      let h = '';
      if (det.boss) {
        const beaten = (P.data.bossesDefeated || {})[p.id], F = Planets.BOSS_FACTIONS[det.boss.faction];
        if (beaten) h += `<p class="ok">☠ ${det.boss.title} — destroyed by you.</p>`;
        else if (P.knowledge(p.id)) h += `<p class="warn">☠ Guarded by <b style="color:${F.color}">${det.boss.title}</b>. You can't land or trade here until it's destroyed. Reward ~${det.boss.reward.toLocaleString()} cr.</p>`;
      }
      if (v.conditions) h += `<div class="grid3">
        <div class="stat"><label>Temperature</label><b>${det.temp}°C</b></div>
        <div class="stat"><label>Atmosphere</label><b>${det.air}</b></div>
        <div class="stat"><label>Gravity</label><b>${det.grav} g</b></div></div>`;

      h += '<h3>Hazards</h3>';
      if (!v.hazards) h += lockedNote(1);
      else if (!det.hazards.length) h += '<p class="muted">None detected.</p>';
      else h += '<ul>' + det.hazards.map((z) => {
        const g = HAZARDS[z].gear, ok = !P.missingGear([g]).length;
        return `<li><span class="${ok ? 'ok' : 'bad'}">${ok ? '✔' : '✖'}</span> ${HAZARDS[z].name} <span class="muted">— needs ${ITEMS[g].name}</span></li>`;
      }).join('') + '</ul>';

      h += '<h3>Resources</h3>';
      if (!v.resources.length) h += '<p class="muted">None identified yet.</p>';
      else h += '<ul>' + v.resources.map((r) => {
        const R = RESOURCES[r], can = P.canHarvest(r);
        return `<li>${Icons.dot(r)}${R.name} <span class="muted">— ${R.tool === 'drill' ? 'needs Mining Drill' : 'by hand'}</span> ${can ? '' : '<span class="bad">✖</span>'}</li>`;
      }).join('') + '</ul>';
      if (!v.allResources) h += '<p class="muted small">Rarer deposits may exist. Explore the surface or scan with a Mk2 scanner.</p>';

      h += '<h3>Known lifeforms</h3>';
      const names = Object.keys(v.species);
      if (names.length) h += '<ul>' + names.map((n) => {
        const disp = v.species[n];
        const label = disp === 'hostile' ? '<span class="bad">Hostile</span>' : disp === 'friendly' ? '<span class="ok">Friendly</span>' : '<span class="muted">Behavior not yet observed</span>';
        const spc = det.aliens.find((x) => x.name === n), kl = spc && spc.kindLabel ? ` <span class="muted">(${spc.kindLabel})</span>` : '';
        return `<li><span class="dot" style="background:${disp === 'hostile' ? '#ff5a4a' : disp === 'friendly' ? '#5ee08a' : '#888'}"></span>${n}${kl} — ${label}</li>`;
      }).join('') + '</ul>';
      const knowsHostile = names.some((n) => v.species[n] === 'hostile') || v.lvl >= 2;
      const th = window.Pilot ? window.Planets.threat(p, det, Pilot.level()) : 0;
      if (knowsHostile && th) h += `<p class="threat t${th}">${'☠'.repeat(th)}<span class="muted">${'☠'.repeat(5 - th)}</span> Hostile threat ${th}/5 · <b>${window.Planets.THREAT_NAMES[th]}</b>${th >= 4 ? ' — the wildlife here hunts you down. Stay close to your ship.' : th === 3 ? ' — packs, and they chase hard.' : ''}</p>`;
      if (v.signatures != null) {
        const unknown = Math.max(0, v.signatures - names.length);
        h += `<p class="muted">${v.signatures ? `${v.signatures} life signature${v.signatures > 1 ? 's' : ''} detected by scan${unknown ? ` · ${unknown} not yet identified` : ''}.` : 'Scan found no life signatures.'}</p>`;
      } else if (!names.length) h += '<p class="muted">None observed yet. Explore the surface to identify life, or scan with Mk3 to detect signatures.</p>';

      h += '<h3>Ancient ruins</h3>';
      const ru = {
        none: '<p class="muted">No ancient signals detected.</p>',
        signal: '<p style="color:#e0b0ff">Ancient signal detected on the surface!</p>',
        strong: '<p style="color:#ffd24a">★ Extremely strong ancient signal — something one of a kind lies here.</p>',
        found: '<p style="color:#e0b0ff">Ruins located on the surface — not yet excavated.</p>',
        excavated: '<p class="muted">Excavated.</p>',
      }[v.ruins];
      h += ru || (v.visited ? '<p class="muted">None found yet. A Mk3 scan can detect ancient signals.</p>' : lockedNote(3));

      h += '<h3>Anomalies</h3>';
      const wh = P.wormholeAt(p, (window.GAME && GAME.CFG.seed) || 1337);
      if (wh.link) {
        const to = wh.link.to, dd = Math.hypot(to.x - p.x, to.y - p.y);
        h += `<p style="color:#c49bff">🌀 Wormhole on the surface → <b>${to.name}</b> (${(dd / 1000).toFixed(0)}k away, ${(Math.hypot(to.x, to.y) / 1000).toFixed(0)}k from Haven)</p>`;
      } else if (wh.exists && (P.data.wormholeSeen[p.id] || v.lvl >= 3)) {
        h += '<p style="color:#c49bff">🌀 A wormhole lies somewhere on the surface. Nobody knows where it leads — only one way to find out.</p>';
      } else if (v.lvl >= 3) h += '<p class="muted">No anomalies detected.</p>';
      else h += v.visited ? '<p class="muted">None found yet. A Mk3 scan can detect gravitational anomalies.</p>' : lockedNote(3);

      h += '<h3>Settlement</h3>';
      if (!v.shops) h += lockedNote(2);
      else h += det.spaceport ? `<p>Spaceport — ${det.shops.map((s) => SHOPS[s]).join(' · ')}</p>` : '<p class="muted">No structures. Wild landing only.</p>';
      return h;
    },
  };

  function detail(k) {
    const d = Planets.details(k, ctx.seed);
    const t = PLANET_TYPES[k.type];
    const full = k.visited, lvl = k.scan;
    const dist = Math.hypot(k.x - ctx.player.x, k.y - ctx.player.y);
    let h = `<div class="dbhead"><img src="assets/planets/${Planets.art(k)}.png" alt=""><div>
      <h2>${k.name}</h2><p class="ptype" style="color:${t.color}">${t.label}</p>
      <p class="muted">Sector ${Math.floor(k.x / CHUNK)}:${Math.floor(k.y / CHUNK)} · ${(dist / 1000).toFixed(1)}k away · ${(Math.hypot(k.x, k.y) / 1000).toFixed(0)}k from Haven ·
      ${full ? '<span class="ok">Visited</span>' : `Scanned with Mk${lvl}`}</p></div></div>`;
    const dom = Domains.at(k.x, k.y);
    h += dom ? `<p class="territory">Territory: <b style="color:${dom.color}">${dom.name}</b> (${Domains.KINDS[dom.kind].label}) · <span style="color:${Domains.relation(dom).color}">${Domains.relation(dom).text}</span></p>` : '<p class="muted">Unclaimed space</p>';
    const isWp = ctx.waypoint && ctx.waypoint.id === k.id;
    h += `<button data-a="wp" data-k="${k.id}" class="${isWp ? 'on' : ''}">${isWp ? '✕ Clear travel marker' : '➤ Mark for travel'}</button>`;

    h += PlanetInfo.sections(k, d);
    return h;
  }

  let query = '', sortBy = 'near';

  // what a search can match: name, type, sector, known resources & lifeforms, status words
  function searchText(k) {
    const det = Planets.details(k, ctx.seed), v = P.view(k, det);
    const words = [k.name, PLANET_TYPES[k.type].label, `sector ${Math.floor(k.x / CHUNK)}:${Math.floor(k.y / CHUNK)}`,
      ...v.resources.map((r) => RESOURCES[r].name), ...Object.keys(v.species),
      k.visited ? 'visited' : 'unvisited', v.shops && det.spaceport ? 'spaceport ' + det.shops.map((x) => SHOPS[x]).join(' ') : '',
      v.ruins && v.ruins !== 'none' && v.ruins !== 'excavated' ? 'ruins artifact' : '',
      Missions.invasionFor(k.id) ? 'invasion mission' : '',
      P.data.wormholes[k.id] || (P.data.wormholeSeen[k.id]) || (v.lvl >= 3 && Planets.hasWormhole(k, ctx.seed)) ? 'wormhole anomaly' : ''];
    return words.join(' ').toLowerCase();
  }

  function entries() {
    const q = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let list = Object.values(P.data.known).map((k) => ({ k, d: Math.hypot(k.x - ctx.player.x, k.y - ctx.player.y) }));
    if (q.length) list = list.filter(({ k }) => { const t = searchText(k); return q.every((w) => t.includes(w)); });
    list.sort(sortBy === 'name' ? (a, b) => a.k.name.localeCompare(b.k.name) : sortBy === 'far' ? (a, b) => Math.hypot(b.k.x, b.k.y) - Math.hypot(a.k.x, a.k.y) : (a, b) => a.d - b.d);
    return list;
  }

  function rowsHtml() {
    const list = entries(), total = Object.keys(P.data.known).length;
    if (!total) return '<p class="muted">No planets scanned yet. Fly near a planet and press R.</p>';
    if (!list.length) return `<p class="muted">No planets match "${query.replace(/[<>&"]/g, '')}".</p>`;
    return list.map(({ k, d }) => {
      const wp = ctx.waypoint && ctx.waypoint.id === k.id;
      return `<div class="row ${k.id === selected ? 'on' : ''}" data-a="sel" data-k="${k.id}">
        <span class="dot" style="background:${PLANET_TYPES[k.type].color}"></span>
        <span class="nm">${k.name}${Missions.invasionFor(k.id) ? ' <span class="bad">⚔</span>' : ''}${P.data.wormholes[k.id] || P.data.wormholeSeen[k.id] ? ' <span style="color:#c49bff">🌀</span>' : ''}</span>
        <span class="meta">${(d / 1000).toFixed(1)}k · ${k.visited ? 'Visited' : k.scan ? 'Mk' + k.scan : 'Signal'}</span>
        <button class="go-btn ${wp ? 'on' : ''}" data-a="wp" data-k="${k.id}" title="${wp ? 'Clear travel marker' : 'Mark for travel'}">${wp ? '✕' : '➤'}</button>
      </div>`;
    }).join('');
  }

  function detailHtml() {
    const sel = P.data.known[selected];
    return sel ? detail(sel) : '<p class="muted">Scan planets with R to fill your database. Basic scans reveal names and conditions; upgrade your Planet Scanner at a Shipyard to learn more.</p>';
  }

  function refreshParts() {
    const list = entries();
    if (!selected && list.length) selected = list[0].k.id;
    root.querySelector('.rows').innerHTML = rowsHtml();
    root.querySelector('.db-detail').innerHTML = detailHtml();
    root.querySelector('.count').textContent = `${list.length === Object.keys(P.data.known).length ? '' : list.length + ' of '}${Object.keys(P.data.known).length} catalogued`;
  }

  function render() {
    const mk = P.scannerLevel();
    root.innerHTML = `
      <div class="db-wrap">
        <div class="db-list">
          <div class="db-title"><h1>Planet Database</h1>
            <p class="muted"><span class="count"></span> · Scanner Mk${mk} · range ${(P.scanRange() / 1000).toFixed(1)}k</p></div>
          <div class="dbsearch">
            <input id="dbq" type="search" placeholder="Search name, type, resource, lifeform, 'ruins'…" value="${query.replace(/"/g, '&quot;')}" autocomplete="off">
            <select id="dbsort"><option value="near">Nearest</option><option value="name">Name</option><option value="far">Farthest from Haven</option></select>
          </div>
          <div class="rows"></div>
          <p class="muted small">➤ marks a planet for travel: a line and arrow on your mini-map point the way.</p>
          <button class="big" data-a="close">Close (P / Esc)</button>
        </div>
        <div class="db-detail"></div>
      </div>`;
    root.querySelector('#dbsort').value = sortBy;
    refreshParts();
  }

  root.addEventListener('input', (e) => {
    if (e.target.id === 'dbq') { query = e.target.value; selected = null; refreshParts(); }
  });
  root.addEventListener('change', (e) => {
    if (e.target.id === 'dbsort') { sortBy = e.target.value; refreshParts(); }
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a;
    if (a === 'close') { close(); return; }
    if (a === 'sel') selected = b.dataset.k;
    if (a === 'wp') {
      e.stopPropagation();
      const k = P.data.known[b.dataset.k];
      const on = !(ctx.waypoint && ctx.waypoint.id === k.id);
      ctx.onWaypoint(on ? k : null);
      selected = k.id;
    }
    refreshParts();
  });

  function open(c) {
    ctx = c; render(); root.classList.remove('hidden');
    const q = root.querySelector('#dbq'); if (q) setTimeout(() => q.focus(), 0);
  }
  function close() { root.classList.add('hidden'); ctx && ctx.onClose && ctx.onClose(); }
  function isOpen() { return !root.classList.contains('hidden'); }
  function refresh() { if (isOpen()) refreshParts(); }

  window.Database = { open, close, isOpen, refresh };
})();
