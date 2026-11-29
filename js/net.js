// net.js — multiplayer client: connects to the game server (server/server.js), tracks the other pilots
// in your galaxy, relays events, and runs the online panel (players + chat, bottom-right).
// The server address comes from Settings → Online, or automatically from the page when the game is
// served by the game server itself (e.g. https://your-game.onrender.com).
(function () {
  'use strict';
  const S = window.Settings;
  let ws = null, me = null, room = null, fleet = null, status = 'off';
  const peers = new Map(); // id -> { id, name, look, model, level, s (latest state), t (when) , rx, ry (render pos) }
  const handlers = {};
  const on = (t, f) => { (handlers[t] = handlers[t] || []).push(f); };
  const emit = (t, d) => (handlers[t] || []).forEach((f) => { try { f(d); } catch (e) { console.error(e); } });

  function autoUrl() {
    if (!/^https?:$/.test(location.protocol) || /claude|anthropic/.test(location.host)) return '';
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  }
  const serverUrl = () => ((S.get('serverUrl') || '').trim() || autoUrl());

  function connect(url) {
    return new Promise((res, rej) => {
      let done = false; const fail = (why) => { if (!done) { done = true; rej(why); } };
      try { ws = new WebSocket(url); } catch (e) { fail('invalid address'); return; }
      const t = setTimeout(() => { fail('no answer'); try { ws.close(); } catch (e) {} }, 8000);
      ws.onopen = () => { clearTimeout(t); status = 'online'; done = true; res(); };
      ws.onerror = () => { clearTimeout(t); fail('connection refused'); };
      ws.onclose = () => { const was = status; status = 'off'; room = null; fleet = null; peers.clear(); renderPanel(); if (was === 'online') emit('closed'); };
      ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } onMsg(m); };
    });
  }
  const send = (o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
  function close() { try { ws && ws.close(); } catch (e) {} ws = null; }

  function onMsg(m) {
    switch (m.t) {
      case 'welcome': me = m.id; break;
      case 'joined': room = m.room; me = m.you; peers.clear(); for (const p of m.players) peers.set(p.id, { ...p, s: null }); renderPanel(); emit('joined', m); break;
      case 'peer-join': peers.set(m.p.id, { ...m.p, s: null }); addChat(null, `${m.p.name} joined the galaxy.`); renderPanel(); emit('peer-join', m.p); break;
      case 'peer-leave': { const p = peers.get(m.id); peers.delete(m.id); if (p) addChat(null, `${p.name} left.`); renderPanel(); emit('peer-leave', p || { id: m.id }); break; }
      case 'host-changed': if (room) room.host = m.name; renderPanel(); break;
      case 'states':
        for (const [id, s] of m.list) {
          let p = peers.get(id); if (!p) { p = { id, name: 'Pilot', s: null }; peers.set(id, p); }
          const nameChanged = s.n && s.n !== p.name;
          p.s = s; p.t = performance.now(); if (s.n) p.name = s.n; if (s.lv) p.level = s.lv;
          if (p.rx == null && isFinite(s.x)) { p.rx = s.x; p.ry = s.y; p.ra = s.a || 0; }
          if (nameChanged) renderPanel();
        }
        if ((performance.now() - lastPanel) > 1000) renderPanel();
        break;
      case 'fleet': fleet = m.fleet; renderPanel(); emit('fleet', fleet); break;
      case 'chat': addChat(m.name, m.text, m.from === me); break;
      default: emit(m.t, m);
    }
  }

  // ---- online panel: who's here + chat (Enter to talk) ----
  let panel = null, lastPanel = 0;
  const chat = [];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function ensurePanel() {
    if (panel) return panel;
    panel = document.createElement('div'); panel.id = 'netpanel'; panel.className = 'hidden';
    panel.innerHTML = '<div class="np-head"></div><div class="np-list"></div><div class="np-chat"></div><input class="np-in hidden" maxlength="200" placeholder="Say something… (Enter to send, Esc to cancel)">';
    document.body.appendChild(panel);
    const inp = panel.querySelector('.np-in');
    inp.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const t = inp.value.trim(); if (t) send({ t: 'chat', text: t }); inp.value = ''; closeChat(); }
      if (e.key === 'Escape') { inp.value = ''; closeChat(); }
    });
    inp.addEventListener('keyup', (e) => e.stopPropagation());
    return panel;
  }
  function openChat() { if (!room) return false; ensurePanel(); const i = panel.querySelector('.np-in'); i.classList.remove('hidden'); i.focus(); return true; }
  function closeChat() { const i = panel && panel.querySelector('.np-in'); if (i) { i.classList.add('hidden'); i.blur(); } }
  const chatting = () => !!(panel && document.activeElement === panel.querySelector('.np-in'));
  function addChat(name, text, mine) {
    chat.push({ name, text, mine, at: Date.now() }); if (chat.length > 40) chat.shift();
    if (name && window.Sfx) Sfx.play('click');
    renderChat();
  }
  function renderChat() {
    if (!panel) return;
    panel.querySelector('.np-chat').innerHTML = chat.slice(-7).map((c) => c.name
      ? `<div class="${c.mine ? 'mine' : ''}"><b>${esc(c.name)}:</b> ${esc(c.text)}</div>` : `<div class="sys">${esc(c.text)}</div>`).join('');
  }
  function where(p) {
    const s = p.s; if (!s) return 'arriving…';
    return s.m === 'surface' ? 'on a planet surface' : s.ar ? 'in a boss battle' : s.m === 'landed' || s.pl ? 'in orbit' : 'flying';
  }
  function renderPanel() {
    lastPanel = performance.now();
    ensurePanel();
    panel.classList.toggle('hidden', !room);
    if (!room) return;
    const inFleet = (id) => fleet && fleet.members.includes(id);
    panel.querySelector('.np-head').innerHTML = `🌐 <b>${esc(room.name)}</b> · code <b class="code">${esc(room.code)}</b> · ${peers.size + 1} pilot${peers.size ? 's' : ''}`;
    panel.querySelector('.np-list').innerHTML = [...peers.values()].map((p) => `<div>${inFleet(p.id) ? '✈ ' : '◆ '}<b>${esc(p.name)}</b> <span class="muted">Lv ${p.level || 1} · ${where(p)}</span>${fleet && fleet.leader === p.id ? ' <span class="lead">leader</span>' : ''}</div>`).join('')
      + `<div class="np-keys">Enter chat · V invite nearest to fleet · Y accept · X leave fleet</div>`;
    renderChat();
  }

  window.Net = {
    connect, send, close, on, serverUrl, openChat, chatting, addChat, renderPanel,
    get me() { return me; }, get room() { return room; }, get fleet() { return fleet; }, get online() { return !!room; }, peers,
    ev(e, scope, to) { send({ t: 'ev', e, scope, to }); },
    inMyFleet: (id) => !!(fleet && fleet.members.includes(id)),
    get fleetLeader() { return fleet ? fleet.leader : null; },
  };
})();
