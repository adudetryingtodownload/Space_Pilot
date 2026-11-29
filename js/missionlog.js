// missionlog.js — the Mission Log (L): view, accept, dismiss and abandon missions from anywhere.
// Active missions · saved offers (from planets, vendors, hailed ships) · the comm network's open contracts.
(function () {
  'use strict';
  const { CHUNK } = window.World;
  const P = window.Profile;
  const root = document.getElementById('missions');
  let ctx = null, sel = null, msg = '';

  const TYPE = {
    bounty: ['🎯', 'Bounty'], raid: ['☠', 'Raid'], strike: ['☠', 'Strike'], warlord: ['👑', 'Warlord bounty'], invasion: ['⚔', 'Invasion'],
    assault: ['🏴', 'Base raid'], courier: ['📦', 'Courier'], smuggle: ['🕶', 'Smuggling'], survey: ['🔭', 'Survey'], fetch: ['🧺', 'Delivery request'],
  };
  const rewardText = (m) => m.type === 'invasion' ? `${m.rewardGood.toLocaleString()}–${m.rewardEvil.toLocaleString()} cr depending on side`
    : `${m.reward.toLocaleString()} cr · ${m.karma > 0 ? '+' + m.karma + ' Good' : m.karma < 0 ? Math.abs(m.karma) + ' Evil' : 'neutral'}`;
  const alignCls = (m) => m.align === 'evil' ? 'evil' : m.align === 'either' ? 'either' : 'good';

  function lists() {
    return {
      active: Missions.active(),
      leads: Missions.leads(),
      net: Missions.network(ctx.player.x, ctx.player.y).filter((m) => !Missions.leads().some((l) => l.id === m.id)),
    };
  }
  function find(id) {
    const L = lists();
    for (const k of ['active', 'leads', 'net']) { const m = L[k].find((x) => x.id === id); if (m) return { m, where: k }; }
    return null;
  }

  function row(m, where) {
    const t = TYPE[m.type] || ['•', m.type];
    const loc = Missions.location(m);
    const d = loc ? `${(Math.hypot(loc.x - ctx.player.x, loc.y - ctx.player.y) / 1000).toFixed(1)}k` : '';
    const marked = loc && ctx.waypoint && ctx.waypoint.id === loc.id;
    return `<div class="row ml-row ${sel === m.id ? 'on' : ''} ${alignCls(m)}" data-a="sel" data-k="${m.id}">
      <span>${t[0]}</span><span class="nm">${marked ? '➤ ' : ''}${m.title}</span><span class="meta">${where === 'active' && m.count && m.progress != null ? m.progress + '/' + m.count : d}</span></div>`;
  }

  function detail(found) {
    if (!found) return `<div class="ml-empty"><h2>Mission Log</h2>
      <p>Pick a mission on the left to see the details.</p>
      <p class="muted small">Missions turn up all over the galaxy: open contracts on the <b>comm network</b> (here), the <b>mission board</b> at spaceports,
      <b>shop vendors</b> who need a hand, friendly <b>natives</b> on wild worlds, and ships you <b>hail</b> (lock on with Q, then T).
      Offers you save stay here for 30 minutes. You can run ${Missions.MAX_ACTIVE} missions at once.</p></div>`;
    const { m, where } = found, t = TYPE[m.type] || ['•', m.type];
    const loc = Missions.location(m);
    let h = `<div class="ml-head ${alignCls(m)}"><span class="ml-icon">${t[0]}</span><div><p class="muted small">${t[1]}${m.source ? ' · ' + m.source : ''}</p><h2>${m.title}</h2></div></div>`;
    if (m.giver) h += `<p class="muted">Offered by <b>${m.giver}</b></p>`;
    h += `<p>${m.desc}</p>`;
    h += `<div class="record"><div><label>Reward</label>${rewardText(m)}</div>`;
    if (loc) {
      const d = Math.hypot(loc.x - ctx.player.x, loc.y - ctx.player.y);
      h += `<div><label>Destination</label>${loc.name} · ${(d / 1000).toFixed(1)}k away · sector ${Math.floor(loc.x / CHUNK)}:${Math.floor(loc.y / CHUNK)}</div>`;
    }
    if (where === 'active' && m.count && m.progress != null) h += `<div><label>Progress</label>${m.progress} / ${m.count}</div>`;
    if (m.type === 'fetch') h += `<div><label>In your hold</label>${Math.min(m.count, P.data.cargo[m.res] || 0)} / ${m.count} ${Planets.RESOURCES[m.res].name}</div>`;
    if (m.expires) h += `<div><label>Offer expires</label>in ${Math.max(1, Math.round((m.expires - Date.now()) / 60000))} min</div>`;
    h += '</div><div class="ml-actions">';
    if (where === 'active') {
      if (loc) h += `<button data-a="mark" data-k="${m.id}">➤ Mark course</button>`;
      h += `<button class="danger" data-a="abandon" data-k="${m.id}">✖ Abandon mission</button>`;
    } else {
      h += `<button class="go" data-a="accept" data-k="${m.id}">✔ Accept mission</button>`;
      if (where === 'net') h += `<button data-a="save" data-k="${m.id}">☆ Save for later</button>`;
      h += `<button class="danger" data-a="dismiss" data-k="${m.id}">✖ ${where === 'leads' ? 'Delete offer' : 'Hide'}</button>`;
    }
    return h + '</div>';
  }

  function render() {
    const keepScroll = ['.rows', '.db-detail'].map((q) => { const e = root.querySelector(q); return [q, e ? e.scrollTop : 0]; });
    const L = lists(), found = sel ? find(sel) : null;
    if (sel && !found) sel = null;
    const sec = (title, arr, where, empty) => `<h3>${title}</h3>` + (arr.length ? arr.map((m) => row(m, where)).join('') : `<p class="muted small">${empty}</p>`);
    root.innerHTML = `<div class="db-wrap">
      <div class="db-list">
        <div class="db-title"><h1>Mission Log</h1><p class="muted">${L.active.length}/${Missions.MAX_ACTIVE} active · ${P.data.missionsDone.good} good · ${P.data.missionsDone.evil} evil done</p></div>
        <div class="rows">
          ${sec(`Active (${L.active.length}/${Missions.MAX_ACTIVE})`, L.active, 'active', 'No active missions.')}
          ${sec('Saved offers', L.leads, 'leads', 'Offers from planets, vendors and hailed ships show up here.')}
          ${sec('📡 Comm network', L.net, 'net', 'No open contracts in this region right now.')}
        </div>
        <button data-a="close">Close (L / Esc)</button>
      </div>
      <div class="db-detail"><div class="msg">${msg}</div>${detail(found)}</div></div>`;
    for (const [q, t] of keepScroll) { const e = root.querySelector(q); if (e) e.scrollTop = t; }
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-a]'); if (!b) return;
    const a = b.dataset.a, k = b.dataset.k; msg = '';
    if (a === 'close') { close(); return; }
    if (a === 'sel') sel = k;
    const f = k ? find(k) : null;
    if (a === 'accept' && f) { const r = Missions.accept(f.m); msg = r.msg; if (r.ok) { const loc = Missions.location(f.m); if (loc) { ctx.onWaypoint(loc); msg += ' Course marked.'; } } }
    if (a === 'save' && f) { Missions.addLead(f.m); msg = 'Offer saved for 30 minutes.'; }
    if (a === 'dismiss' && f) { Missions.dismiss(k); msg = 'Offer removed.'; sel = null; }
    if (a === 'abandon' && f) { Missions.abandon(k); msg = 'Mission abandoned.'; sel = null; }
    if (a === 'mark' && f) { ctx.onWaypoint(Missions.location(f.m)); msg = 'Course marked: ' + Missions.location(f.m).name + '.'; }
    render();
  });

  function open(c, selectId) { ctx = c; msg = ''; if (selectId) sel = selectId; render(); root.classList.remove('hidden'); }
  function close() { root.classList.add('hidden'); ctx && ctx.onClose && ctx.onClose(); }
  const isOpen = () => !root.classList.contains('hidden');
  window.MissionLog = { open, close, isOpen };
})();
