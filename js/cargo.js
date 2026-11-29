// cargo.js — the Cargo panel (C). Shows your ship hold and your pilot's pack.
// Drop cargo (jettisoned in space, set on the ground on foot), load your pack into the ship, or take things out.
(function () {
  'use strict';
  const { RESOURCES } = window.Planets;
  const P = window.Profile;
  const root = document.getElementById('cargo');
  let ctx = null, msg = '';

  const bar = (used, cap) => `<div class="cbar"><i style="width:${Math.min(100, (used / cap) * 100)}%;background:${used >= cap ? '#ff7a5a' : '#5ec0ff'}"></i></div>`;
  const name = (k) => `${Icons.dot(k)}${RESOURCES[k].name}`;

  function render() {
    const keepScroll = ['.cg-wrap'].map((q) => { const e = root.querySelector(q); return [q, e ? e.scrollTop : 0]; });
    const onFoot = ctx.mode === 'surface', atShip = !onFoot || ctx.nearShip();
    const canDropHold = !onFoot || atShip; // on foot you can only unload the ship while standing at it
    const hold = Object.entries(P.data.cargo), pack = Object.entries(P.data.pack);
    let h = `<div class="cg-wrap"><div class="cg-head"><h1>Cargo</h1>
      <p class="muted">${onFoot ? (atShip ? 'You\'re standing at your ship — you can move things between your pack and the hold.' : 'On foot. Walk back to your ship to load your pack into the hold.') : 'In space. Dropped cargo is jettisoned in a canister you can fly back over to recover.'}</p></div>`;
    // pack
    if (onFoot || pack.length) {
      h += `<div class="cg-sec"><h3>🎒 Pilot pack <span class="muted">${P.packUsed()} / ${P.packCap()}</span></h3>${bar(P.packUsed(), P.packCap())}`;
      h += pack.length ? '<table class="cg">' + pack.map(([k, n]) => `<tr><td>${name(k)}</td><td class="q">${n}</td><td>
        ${atShip ? `<button class="go" data-a="load" data-k="${k}">Load → ship</button>` : ''}
        <button data-a="pdrop" data-k="${k}" data-n="1">Drop 1</button><button data-a="pdrop" data-k="${k}" data-n="999">Drop all</button></td></tr>`).join('') + '</table>'
        : '<p class="muted small">Empty. Things you gather on foot go here.</p>';
      if (pack.length && atShip) h += `<button class="go wide" data-a="loadall">Load everything into the ship</button>`;
      h += `<p class="muted small">Bigger packs are sold at Outfitters. If you black out on the surface, your pack is lost — load it into the ship to keep it safe.</p></div>`;
    }
    // ship hold
    h += `<div class="cg-sec"><h3>🚀 Ship hold <span class="muted">${P.cargoUsed()} / ${P.cargoCap()}</span></h3>${bar(P.cargoUsed(), P.cargoCap())}`;
    h += hold.length ? '<table class="cg">' + hold.map(([k, n]) => `<tr><td>${name(k)}</td><td class="q">${n}</td><td>
        ${onFoot && atShip ? `<button data-a="take" data-k="${k}">→ Pack</button>` : ''}
        ${canDropHold ? `<button data-a="hdrop" data-k="${k}" data-n="1">${onFoot ? 'Drop 1' : 'Jettison 1'}</button><button data-a="hdrop" data-k="${k}" data-n="999">${onFoot ? 'Drop all' : 'Jettison all'}</button>` : ''}</td></tr>`).join('') + '</table>'
      : '<p class="muted small">Empty.</p>';
    h += `<p class="muted small">Cargo Bay Expansions at Shipyards add +40 hold space each.</p></div>`;
    if (P.data.artifacts.length) h += `<div class="cg-sec"><h3>✦ Artifacts</h3><ul>${P.data.artifacts.map((a) => `<li>${a.unique ? '★ ' : ''}${a.name} <span class="muted">~${a.value.toLocaleString()} cr</span></li>`).join('')}</ul><p class="muted small">Artifacts don't take hold space. Sell them at a spaceport or store them at Haven.</p></div>`;
    h += `<div class="msg">${msg}</div><button class="wide" data-a="close">Close (C / Esc)</button></div>`;
    root.innerHTML = h;
    for (const [q, t] of keepScroll) { const e = root.querySelector(q); if (e) e.scrollTop = t; }
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.a, k = b.dataset.k, n = +b.dataset.n; msg = '';
    if (a === 'close') { close(); return; }
    if (a === 'load' || a === 'loadall') {
      const moved = P.loadPack(a === 'load' ? k : null);
      msg = moved ? `Loaded ${moved} into the ship hold.` : 'The ship hold is full.';
      if (P.packUsed() && moved) msg += ' Hold is full — some stayed in your pack.';
    }
    if (a === 'take') { const t = P.unloadToPack(k, 999); msg = t ? `Moved ${t} ${RESOURCES[k].name} into your pack.` : 'Your pack is full.'; }
    if (a === 'pdrop') { const t = P.removePack(k, n); ctx.onDrop(k, t); P.save(); msg = `Dropped ${t} ${RESOURCES[k].name}.`; }
    if (a === 'hdrop') { const t = P.removeCargo(k, n); ctx.onDrop(k, t); P.save(); msg = `${ctx.mode === 'surface' ? 'Dropped' : 'Jettisoned'} ${t} ${RESOURCES[k].name}.`; }
    render();
  });

  function open(c) { ctx = c; msg = ''; render(); root.classList.remove('hidden'); }
  function close() { root.classList.add('hidden'); ctx && ctx.onClose && ctx.onClose(); }
  const isOpen = () => !root.classList.contains('hidden');
  window.Cargo = { open, close, isOpen };
})();
