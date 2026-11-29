// menu.js — main menu (New Game, Continue, Online, Settings) and the in-game pause menu (Esc).
// Starting or loading a game writes the chosen save slot and reloads the page straight into it.
(function () {
  'use strict';
  const P = window.Profile, S = window.Settings;
  const root = document.getElementById('menu');
  let screen = 'main', inGame = false, msg = '', setTab = 'gameplay', onlineTab = 'host', confirmDel = null;
  const ng = { pilot: '', model: 'vanguard', background: 'drifter', difficulty: 'normal', seed: '', slot: null, look: { suit: 'pathfinder', color: 0, pet: 'pup', petColor: 0 } };

  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ago = (t) => { if (!t) return 'a while ago'; const m = (Date.now() - t) / 60000; return m < 1 ? 'just now' : m < 60 ? `${m | 0} min ago` : m < 1440 ? `${(m / 60) | 0} h ago` : `${(m / 1440) | 0} days ago`; };
  const hours = (s) => { s = s || 0; const h = (s / 3600) | 0, m = ((s % 3600) / 60) | 0; return h ? `${h}h ${m}m` : `${m}m`; };
  const shipImg = (k) => `<img class="shipimg" src="assets/ships/ship_${P.SHIP_MODELS[k].sprite}.png" alt="">`;
  const saves = () => P.listSlots().filter((s) => !s.empty).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0));

  function launch(slot) { const h = P.homeSeed(slot); if (h != null) P.prepareGalaxy(slot, h); P.freeze(); /* callers save first; nothing may write after this */ try { sessionStorage.removeItem('spacepilot-online'); } catch (e) {} P.setActive(slot); try { sessionStorage.setItem('spacepilot-launch', '1'); } catch (e) {} location.reload(); }

  // ---------- screens ----------
  function mainScreen() {
    const list = saves(), last = list[0];
    return `<div class="mm">
      <div class="mm-title"><h1>SPACE PILOT</h1><p>an endless galaxy · working title</p></div>
      <div class="mm-buttons">
        ${inGame ? '<button class="mm-btn primary" data-a="resume">Resume</button>' : ''}
        <button class="mm-btn ${!inGame && last ? 'primary' : ''}" data-a="go" data-k="continue" ${list.length ? '' : 'disabled'}>Continue${last ? `<small>${esc(last.pilot)} · ${P.SHIP_MODELS[last.model] ? P.SHIP_MODELS[last.model].name : ''} · ${ago(last.lastPlayed)}</small>` : '<small>No saved pilots yet</small>'}</button>
        <button class="mm-btn ${!list.length && !inGame ? 'primary' : ''}" data-a="go" data-k="new">New Game<small>Choose your ship and start fresh</small></button>
        <button class="mm-btn" data-a="go" data-k="online">Online<small>Host or join a shared galaxy</small></button>
        <button class="mm-btn" data-a="go" data-k="settings">Settings</button>
        ${inGame ? '<button class="mm-btn" data-a="savequit">Save &amp; quit to title</button>' : ''}
      </div>
      <p class="mm-foot">${inGame ? `Playing as ${esc(P.data.meta.pilot)} · slot ${P.slot}` : 'v0.1 prototype'}</p>
    </div>`;
  }

  function continueScreen() {
    const all = P.listSlots(), list = saves();
    let h = `<div class="mm-panel"><h2>Continue</h2>`;
    if (list.length) {
      const l = list[0];
      h += `<div class="save-hero">${shipImg(l.model)}<div><b>${esc(l.pilot)}</b><p class="muted">Slot ${l.n} · ${P.SHIP_MODELS[l.model] ? P.SHIP_MODELS[l.model].name : ''} · last played ${ago(l.lastPlayed)}</p></div>
        <button class="go big" data-a="load" data-k="${l.n}">▶ Continue</button></div>`;
    }
    h += '<h3>Saved pilots</h3><div class="slots">';
    for (const s of all) {
      if (s.empty) { h += `<div class="slot empty"><span class="slot-n">${s.n}</span><span class="muted">Empty slot</span><button data-a="newin" data-k="${s.n}">New game here</button></div>`; continue; }
      const t = s.karma >= 20 ? 'good' : s.karma <= -20 ? 'evil' : '';
      h += `<div class="slot"><span class="slot-n">${s.n}</span>${shipImg(s.model)}
        <div class="slot-info"><b>${esc(s.pilot)}</b> <span class="tag">${P.DIFFICULTY[s.difficulty] ? P.DIFFICULTY[s.difficulty].name : ''}</span> ${t ? `<span class="tag ${t}">${t}</span>` : ''}
          <p class="muted small">Lv ${s.level || 1} · ${P.BACKGROUNDS[s.background] ? P.BACKGROUNDS[s.background].name : ''} · ${(s.credits || 0).toLocaleString()} cr · ${s.known} planets charted · played ${hours(s.playTime)} · ${ago(s.lastPlayed)} · galaxy #${s.seed}</p></div>
        ${confirmDel === s.n ? `<button class="danger" data-a="del" data-k="${s.n}">Really delete?</button><button data-a="nodel">Keep</button>`
          : `<button class="go" data-a="load" data-k="${s.n}">Load</button><button class="danger" data-a="askdel" data-k="${s.n}">Delete</button>`}</div>`;
    }
    return h + `</div><div class="mm-actions"><button data-a="go" data-k="main">← Back</button></div></div>`;
  }

  function statBar(label, v) { return `<div class="sbar"><span>${label}</span><i><b style="width:${Math.max(4, Math.min(100, v))}%"></b></i></div>`; }
  // astronaut suit + color, companion + color (animated canvases from crew.js). Shared with the Pilot Record (K).
  function crewPicker(L) {
    const C = window.Crew; if (!C) return '';
    const hsl = (h, s, l) => `hsl(${h},${s * 100}%,${l * 100}%)`;
    let h = `<h3>Your astronaut</h3><div class="crew-row">` + Object.entries(C.SUITS).map(([k, S]) => `<button class="crewcard ${L.suit === k ? 'on' : ''}" data-a="suit" data-k="${k}"><canvas width="88" height="104" data-crew="suit" data-k="${k}" data-c="${L.suit === k ? L.color : S.color}" data-state="${L.suit === k ? 'walk' : 'idle'}"></canvas><b>${S.name}</b></button>`).join('') + '</div>';
    h += `<div class="crew-sw">` + C.COLORS.map((c, i) => `<button class="sw ${L.color === i ? 'on' : ''}" title="${c.name}" data-a="scolor" data-k="${i}" style="background:${hsl(c.h, c.s, c.l)}"></button>`).join('') + `</div><p class="muted small">${C.SUITS[L.suit].blurb}</p>`;
    h += `<h3>Companion</h3><div class="crew-row">` + Object.entries(C.PETS).map(([k, P]) => `<button class="crewcard ${L.pet === k ? 'on' : ''}" data-a="pet" data-k="${k}"><canvas width="84" height="70" data-crew="pet" data-k="${k}" data-c="${L.pet === k ? L.petColor : 0}" data-state="${L.pet === k ? 'walk' : 'idle'}"></canvas><b>${P.name.split(' ')[0]}</b><small>${P.perk}</small></button>`).join('') +
      `<button class="crewcard ${!L.pet ? 'on' : ''}" data-a="pet" data-k=""><div class="nopet">—</div><b>None</b><small>Go it alone</small></button></div>`;
    const PP = L.pet && C.PETS[L.pet];
    if (PP) h += `<div class="crew-sw">` + PP.colors.map((c, i) => `<button class="sw ${L.petColor === i ? 'on' : ''}" data-a="pcolor" data-k="${i}" style="background:${hsl(c[0], c[1], c[2])}"></button>`).join('') + `</div><p class="muted small"><b>${PP.name}</b> — ${PP.perk}: ${PP.perkDesc}</p>`;
    return h;
  }
  window.CrewPicker = { html: crewPicker,
    apply(L, a, k) { // returns true if it handled the click
      if (a === 'suit') { L.suit = k; L.color = window.Crew.SUITS[k].color; return true; }
      if (a === 'scolor') { L.color = +k; return true; }
      if (a === 'pet') { L.pet = k || null; L.petColor = 0; return true; }
      if (a === 'pcolor') { L.petColor = +k; return true; }
      return false;
    } };
  function newScreen() {
    if (ng.slot == null) ng.slot = P.firstEmptySlot() || 1;
    const slots = P.listSlots(), target = slots.find((s) => s.n === ng.slot);
    const M = P.SHIP_MODELS;
    let h = `<div class="mm-panel wide"><h2>New Game</h2><div class="ng-grid"><div>`;
    h += `<h3>Pilot name</h3><input id="ng-pilot" maxlength="24" placeholder="Pilot" value="${esc(ng.pilot)}">`;
    h += `<h3>Choose your ship</h3><div class="ships">` + Object.keys(M).map((k) => `<button class="shipcard ${ng.model === k ? 'on' : ''}" data-a="model" data-k="${k}">${shipImg(k)}<b>${M[k].name}</b><small>${M[k].role}</small></button>`).join('') + '</div>';
    const m = M[ng.model];
    h += `<div class="shipinfo"><p><b>${m.name}</b> — ${m.desc}</p>
      ${statBar('Speed', 50 + (m.speed - 1) * 160)}${statBar('Handling', 50 + (m.turn - 1) * 160)}${statBar('Hull', 50 + m.hull * 0.75)}${statBar('Cargo', 50 + m.cargo * 0.8)}${statBar('Firepower', 50 + (1 - m.fire) * 200)}</div>`;
    h += crewPicker(ng.look);
    h += `</div><div>`;
    h += `<h3>Background</h3><div class="opts">` + Object.entries(P.BACKGROUNDS).map(([k, b]) => `<button class="opt ${ng.background === k ? 'on' : ''}" data-a="bg" data-k="${k}"><b>${b.name}</b><small>${b.desc}</small></button>`).join('') + '</div>';
    h += `<h3>Difficulty</h3><div class="opts hrow">` + Object.entries(P.DIFFICULTY).map(([k, d]) => `<button class="opt ${ng.difficulty === k ? 'on' : ''}" data-a="dif" data-k="${k}"><b>${d.name}</b><small>${d.desc}</small></button>`).join('') + '</div>';
    h += `<h3>Galaxy</h3><div class="seedrow"><input id="ng-seed" inputmode="numeric" placeholder="Random" value="${esc(ng.seed)}"><button data-a="seed">🎲 Random</button><button data-a="seedhome">Classic (#1337)</button></div>
      <p class="muted small">Same number = same galaxy. Share it with a friend to explore the same stars.</p>`;
    h += `<h3>Save slot</h3><div class="opts hrow">` + slots.map((s) => `<button class="opt slotpick ${ng.slot === s.n ? 'on' : ''}" data-a="slot" data-k="${s.n}"><b>Slot ${s.n}</b><small>${s.empty ? 'Empty' : esc(s.pilot)}</small></button>`).join('') + '</div>';
    if (target && !target.empty) h += `<p class="warn small">⚠ This will overwrite ${esc(target.pilot)} in slot ${target.n}.</p>`;
    h += `</div></div><div class="mm-actions"><button data-a="go" data-k="main">← Back</button><button class="go big" data-a="start">Launch ▶</button></div></div>`;
    return h;
  }

  function onlineScreen() {
    const url = S.get('serverUrl');
    const name = S.get('playerName') || (P.data.meta && P.data.meta.pilot) || 'Pilot';
    let h = `<div class="mm-panel"><h2>Online</h2>
      <nav class="tabs"><button data-a="otab" data-k="host" class="${onlineTab === 'host' ? 'on' : ''}">Host a game</button><button data-a="otab" data-k="join" class="${onlineTab === 'join' ? 'on' : ''}">Join a game</button></nav>`;
    h += `<p class="muted small">Playing as <b>${esc(name)}</b> · server: ${Net.serverUrl() ? esc(Net.serverUrl()) : '<span class="warn">not set up yet</span>'} (change both in Settings → Online)</p>`;
    if (onlineTab === 'host') {
      h += `<div class="form">
        <label>Galaxy name<input id="on-name" value="${esc(name)}'s galaxy"></label>
        <label>Max players<select id="on-max">${[2, 4, 8, 16].map((n) => `<option ${n === 8 ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Visibility<select id="on-vis"><option>Public — listed for everyone</option><option>Friends only</option><option>Private — invite code</option></select></label>
        <label>Password <input id="on-pass" type="password" placeholder="Optional"></label>
        <label>Which save<select id="on-save">${saves().map((s) => `<option value="${s.n}">${esc(s.pilot)} (slot ${s.n})</option>`).join('') || '<option>No saves yet</option>'}</select></label>
        <label class="chk"><input type="checkbox" id="on-pvp" ${S.get('pvp') ? 'checked' : ''}> Allow player-vs-player combat</label>
      </div><div class="mm-actions"><button class="go big" data-a="host">Start hosting</button></div>`;
    } else {
      h += `<div class="form"><label>Invite code<input id="on-code" placeholder="e.g. NEBULA-42" style="text-transform:uppercase"></label>
        <label>Password <input id="on-jpass" type="password" placeholder="If the galaxy has one"></label>
        <label>Which pilot<select id="on-save">${saves().map((s) => `<option value="${s.n}">${esc(s.pilot)} (slot ${s.n})</option>`).join('') || '<option>No saves yet</option>'}</select></label></div>
        <div class="mm-actions"><button class="go" data-a="joincode">Join with code</button><button data-a="refresh">↻ Refresh list</button></div>
        <p class="muted small">Your pilot, ship, gear and level come with you. The galaxy is the host's (what you chart there is kept separately from your own galaxy).</p>
        <h3>Public galaxies</h3><div class="slots">${roomList && roomList.length ? roomList.map((r) => `<div class="slot"><div><b>${esc(r.name)}</b><p class="muted small">${esc(r.host)} · ${r.players}/${r.max} pilots · galaxy #${r.seed}${r.locked ? ' · 🔒' : ''}${r.pvp ? ' · PvP' : ''}</p></div><button class="go" data-a="joinroom" data-k="${esc(r.code)}">Join</button></div>`).join('')
          : `<div class="slot empty"><span class="muted">${Net.serverUrl() ? 'Press refresh to look for games.' : 'Set a game server address in Settings → Online.'}</span></div>`}</div>`;
    }
    return h + `<div class="msg">${msg}</div><div class="mm-actions"><button data-a="go" data-k="main">← Back</button></div></div>`;
  }

  const KEYS = [['W / S', 'Throttle / brake'], ['A / D', 'Turn'], ['Space', 'Fire guns'], ['F', 'Secondary weapon'], ['1 / 2', 'Switch weapons'], ['Shift', 'Afterburner'],
    ['Q', 'Lock on'], ['R', 'Scan'], ['T', 'Hail'], ['E', 'Land / interact'], ['J', 'Warp'], ['M / Tab', 'Sector map'], ['P', 'Planet database'], ['L', 'Mission log'],
    ['C', 'Cargo'], ['N', 'Next mission marker'], ['B', 'Way home'], ['H', 'Hide controls'], ['Esc', 'Pause menu']];
  function settingsScreen() {
    let h = `<div class="mm-panel wide"><h2>Settings</h2><nav class="tabs">${S.TABS.map(([k, l]) => `<button data-a="stab" data-k="${k}" class="${setTab === k ? 'on' : ''}">${l}</button>`).join('')}</nav><div class="setlist">`;
    for (const o of S.OPTIONS.filter((x) => x.tab === setTab)) {
      const soon = o.live ? '' : '<span class="soon">coming soon</span>';
      const v = S.get(o.key);
      let ctl = '';
      if (o.type === 'toggle') ctl = `<label class="switch"><input type="checkbox" data-s="${o.key}" ${v ? 'checked' : ''}><i></i></label>`;
      if (o.type === 'select') ctl = `<select data-s="${o.key}">${o.options.map(([val, l]) => `<option value="${val}" ${String(v) === val ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
      if (o.type === 'range') ctl = `<input type="range" min="${o.min}" max="${o.max}" value="${v}" data-s="${o.key}"><span class="rv">${v}</span>`;
      if (o.type === 'text') ctl = `<input type="text" data-s="${o.key}" value="${esc(v || '')}" placeholder="${esc(o.placeholder || '')}">`;
      if (o.type === 'button') ctl = `<button data-a="sbtn" data-k="${o.key}">${o.text}</button>`;
      if (o.type === 'keys') { h += `<div class="setrow col"><span>${o.label}</span><div class="keys">${KEYS.map(([k, d]) => `<div><kbd>${k}</kbd><span>${d}</span></div>`).join('')}</div></div>`; continue; }
      h += `<div class="setrow"><span>${o.label} ${soon}</span><span class="ctl">${ctl}</span></div>`;
    }
    h += `</div><div class="msg">${msg}</div><div class="mm-actions"><button data-a="go" data-k="main">← Back</button><button class="danger" data-a="sreset">Reset to defaults</button></div></div>`;
    return h;
  }

  function render() {
    const html = screen === 'continue' ? continueScreen() : screen === 'new' ? newScreen() : screen === 'online' ? onlineScreen() : screen === 'settings' ? settingsScreen() : mainScreen();
    root.innerHTML = `<div class="mm-wrap ${inGame ? 'paused' : ''}">${html}</div>`;
  }

  // ---------- events ----------
  function readNewGameInputs() {
    const p = root.querySelector('#ng-pilot'); if (p) ng.pilot = p.value;
    const s = root.querySelector('#ng-seed'); if (s) ng.seed = s.value.replace(/[^0-9]/g, '');
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const a = b.dataset.a, k = b.dataset.k; if (window.Sfx) Sfx.play('click');
    if (screen === 'new') readNewGameInputs();
    msg = '';
    switch (a) {
      case 'go': screen = k; confirmDel = null; break;
      case 'resume': close(); return;
      case 'savequit': hooks.beforeQuit && hooks.beforeQuit(); P.save(); try { sessionStorage.removeItem('spacepilot-online'); } catch (e) {} location.reload(); return;
      case 'load': if (inGame) { hooks.beforeQuit && hooks.beforeQuit(); P.save(); } launch(+k); return;
      case 'newin': ng.slot = +k; screen = 'new'; break;
      case 'askdel': confirmDel = +k; break;
      case 'nodel': confirmDel = null; break;
      case 'del': if (inGame && +k === P.slot) { msg = '<span class="warn">You can\'t delete the pilot you\'re playing right now.</span>'; confirmDel = null; break; } P.deleteSlot(+k); confirmDel = null; break;
      case 'model': ng.model = k; break;
      case 'suit': case 'scolor': case 'pet': case 'pcolor': CrewPicker.apply(ng.look, a, k); break;
      case 'bg': ng.background = k; break;
      case 'dif': ng.difficulty = k; break;
      case 'slot': ng.slot = +k; break;
      case 'seed': ng.seed = String(1 + ((Math.random() * 999998) | 0)); break;
      case 'seedhome': ng.seed = '1337'; break;
      case 'start': {
        const seed = +ng.seed || 1 + ((Math.random() * 999998) | 0);
        if (inGame) { hooks.beforeQuit && hooks.beforeQuit(); P.save(); }
        P.newGame(ng.slot, { pilot: ng.pilot.trim() || 'Pilot', model: ng.model, background: ng.background, difficulty: ng.difficulty, seed, look: ng.look });
        launch(ng.slot); return;
      }
      case 'otab': onlineTab = k; break;
      case 'host': case 'joincode': case 'refresh': tryOnline(a); return;
      case 'joinroom': tryOnline('joincode', k); return;
      case 'stab': setTab = k; break;
      case 'sbtn':
        if (k === 'fullscreen') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); }
        else msg = 'Key rebinding is coming soon.';
        break;
      case 'sreset': S.reset(); msg = 'Settings reset.'; hooks.onSettings && hooks.onSettings(); break;
    }
    render();
  });
  root.addEventListener('input', (e) => {
    const el = e.target; const k = el.dataset && el.dataset.s; if (!k) return;
    const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value;
    S.set(k, v);
    if (el.type === 'range') { const rv = el.parentNode.querySelector('.rv'); if (rv) rv.textContent = v; }
    hooks.onSettings && hooks.onSettings();
  });

  // Online: there's no game server yet. If one is configured, try to reach it and report honestly.
  // ---- online: host / join / list. The game itself connects after launch (net.js + game.js). ----
  const ONLINE_KEY = 'spacepilot-online';
  function saveNow() { if (inGame) { hooks.beforeQuit && hooks.beforeQuit(); P.save(); } }
  let roomList = null;
  function onlineSlot() { const sel = root.querySelector('#on-save'); return sel && +sel.value ? +sel.value : (saves()[0] || {}).n; }
  function launchOnline(slot, session) {
    try { sessionStorage.setItem(ONLINE_KEY, JSON.stringify(session)); } catch (e) {}
    P.setActive(slot); try { sessionStorage.setItem('spacepilot-launch', '1'); } catch (e) {} location.reload();
  }
  // ask the server something with a throwaway connection
  function ask(msgObj, want) {
    return new Promise((res, rej) => {
      const url = window.Net && Net.serverUrl(); if (!url) { rej('no server set'); return; }
      let ws; try { ws = new WebSocket(url); } catch (e) { rej('invalid address'); return; }
      const t = setTimeout(() => { rej('no answer'); try { ws.close(); } catch (e) {} }, 7000);
      ws.onerror = () => { clearTimeout(t); rej('connection refused'); };
      ws.onopen = () => ws.send(JSON.stringify(msgObj));
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.t === want || m.t === 'error') { clearTimeout(t); try { ws.close(); } catch (x) {} m.t === 'error' ? rej(m.msg) : res(m); } };
    });
  }
  const noServer = () => '<span class="warn">No game server address.</span> Put your server\'s address (e.g. <b>wss://your-game.onrender.com/ws</b>) in Settings → Online, or open the game from the server\'s own web address.';
  async function tryOnline(what, codeArg) {
    const url = window.Net && Net.serverUrl();
    if (!url) { msg = noServer(); render(); return; }
    const slot = onlineSlot();
    if (!slot) { msg = '<span class="warn">You need a saved pilot first.</span> Start a New Game, then come back here.'; render(); return; }
    const val = (id) => (root.querySelector(id) || {}).value || '';
    if (what === 'host') {
      const vis = val('#on-vis').startsWith('Private') ? 'private' : val('#on-vis').startsWith('Friends') ? 'friends' : 'public';
      msg = 'Connecting…'; render();
      try { await ask({ t: 'list' }, 'list'); } catch (e) { msg = `<span class="warn">Couldn't reach the game server</span> (${esc(e)}).`; render(); return; }
      saveNow(); const home = P.homeSeed(slot); if (home != null) P.prepareGalaxy(slot, home); // you host your own galaxy
      P.freeze(); // nothing may overwrite the swapped save before the reload
      launchOnline(slot, { url, action: 'host', name: val('#on-name'), max: +val('#on-max') || 8, vis, pass: val('#on-pass'), pvp: !!(root.querySelector('#on-pvp') || {}).checked });
      return;
    }
    if (what === 'refresh') {
      msg = 'Looking for galaxies…'; render();
      try { const m = await ask({ t: 'list' }, 'list'); roomList = m.rooms; msg = roomList.length ? '' : 'No public galaxies right now. Host one!'; }
      catch (e) { msg = `<span class="warn">Couldn't reach the game server</span> (${esc(e)}).`; }
      render(); return;
    }
    // join (by code or from the list)
    const code = (codeArg || val('#on-code')).trim().toUpperCase();
    if (!code) { msg = 'Type an invite code first.'; render(); return; }
    msg = `Joining ${esc(code)}…`; render();
    try {
      const m = await ask({ t: 'peek', code }, 'peek');
      saveNow(); P.prepareGalaxy(slot, m.room.seed); P.freeze(); // your pilot travels to their galaxy
      launchOnline(slot, { url, action: 'join', code, pass: val('#on-jpass') });
    } catch (e) { msg = `<span class="warn">${esc(e)}</span>`; render(); }
  }

  let hooks = {};
  function open(where, opts) { inGame = !!(opts && opts.inGame); hooks = (opts && opts.hooks) || hooks; screen = where || 'main'; msg = ''; confirmDel = null; render(); root.classList.remove('hidden'); }
  function close() { root.classList.add('hidden'); hooks.onClose && hooks.onClose(); }
  const isOpen = () => !root.classList.contains('hidden');
  function back() { if (screen !== 'main') { screen = 'main'; msg = ''; render(); return true; } if (inGame) { close(); return true; } return false; }
  window.Menu = { open, close, isOpen, back, get inGame() { return inGame; } };
})();
