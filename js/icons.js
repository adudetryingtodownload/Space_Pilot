// icons.js — item, resource and gear icons from sprite sheets (64px cells):
//   assets/items/items.png (6×7): raw materials, trade goods, warp cells, ammo   — sliced from items_source.png
//   assets/items/gear.png  (8×7): pilot weapons, suits & gear, tools, ship upgrades, ship weapons — from gear_source.png
// Icons.html(key, size) / Icons.dot(key) for menus, Icons.draw(ctx, key, x, y, size) for the canvas.
(function () {
  'use strict';
  const SHEETS = [
    { src: 'assets/items/items.png', cols: 6, rows: 7, keys: [
      'iron', 'copper', 'gold', 'crystal', 'ice', 'helium',
      'spores', 'kelp', 'herbs', 'relic', 'hide', 'contraband',
      'voidcrystal', 'silicon', 'sulfur', 'coral', 'pearls', 'amber',
      'frostlotus', 'titanium', 'obsidian', 'uranium', 'platinum', 'diamonds',
      'plasmagel', 'darkmatter', 'aetherbloom', 'rations', 'textiles', 'spice',
      'machinery', 'medicine', 'electronics', 'weaponparts', 'luxuries', 'robotics',
      'artwork', 'warpcell', 'missile', 'torpedo', 'mine', 'emp'] },
    { src: 'assets/items/gear.png', cols: 8, rows: 7, keys: [
      'blaster', 'pulse', 'scatter', 'needler', 'ion', 'marksman', 'grenade', 'plasmashot',
      'heavyrep', 'singularity', 'lance', 'repeater', 'nova', 'ember', 'drill', 'plasma',
      'scanner', 'vacsuit', 'hazmat', 'thermal', 'gravboots', 'vest', 'boosters', 'armorplate',
      'pack', 'phasevest', 'exosuit', 'engine', 'thrusters', 'cannons', 'hull', 'cargo',
      'shield', 'pointdef', 'afterburner', 'warpdrive', 'fueltank', 'shipscan', 'enginecore', 'scanlens',
      'sw_blaster', 'sw_laser', 'sw_cannon', 'sw_flak', 'sw_rail', 'sw_gatling', 'sw_storm', 'sw_plasma',
      'sw_hellfire', 'sw_ion', 'sw_missile', 'sw_torpedo', 'sw_mines', 'sw_emp', 'sw_swarm', 'sw_nova'] },
    // new-worlds sheet (6×6): suits, Thermal Lance, new-world resources and goods (sliced from the generated art)
    { src: 'assets/items/worlds.png', cols: 6, rows: 6, optional: true, keys: [
      'radsuit', 'magmasuit', 'cryosuit', 'stormsuit', 'sporemask', 'biosuit',
      'resohelm', 'voidsuit', 'cleats', 'lightningrod', 'thermallance', 'scrap',
      'mycelium', 'cryocrystal', 'orchid', 'magmacore', 'stormcell', 'alloy',
      'heartseed', 'lichen', 'vinesilk', 'resin', 'powercell', 'truffle',
      'prism', 'fireopal', 'ichor', 'circuit', 'isotope', 'thunderglass',
      'datacore', 'gravshard', 'holovids', 'stimpacks', 'fusioncells', 'terraform'] },
  ];
  const S = 64, MAP = {};
  for (const sh of SHEETS) {
    sh.img = new Image();
    if (sh.optional) sh.img.onload = () => sh.keys.forEach((k, i) => (MAP[k] = { sh, i })); // only once the art exists
    else sh.keys.forEach((k, i) => (MAP[k] = { sh, i }));
    sh.img.src = sh.src;
  }
  // rare quest/cave gear borrows a similar icon until it gets its own art
  const ALIAS = { arcstaff: 'ion', cryorifle: 'marksman', voidbow: 'repeater', magmacannon: 'grenade', spinegun: 'scatter', cityshield: 'vest', jetboots: 'boosters', gravgloves: 'pack', bonearmor: 'armorplate', quantumdrill: 'plasma' };
  for (const k in ALIAS) if (!MAP[k] && MAP[ALIAS[k]]) MAP[k] = MAP[ALIAS[k]];
  const has = (k) => k in MAP;
  function html(k, size = 20, color) {
    const m = MAP[k]; if (!m) return color ? `<span class="dot" style="background:${color}"></span>` : '';
    const { sh, i } = m, sc = size / S;
    return `<i class="ico" style="width:${size}px;height:${size}px;background-image:url(${sh.src});background-size:${sh.cols * S * sc}px ${sh.rows * S * sc}px;background-position:-${(i % sh.cols) * S * sc}px -${Math.floor(i / sh.cols) * S * sc}px"></i>`;
  }
  const dot = (k, size) => { const R = window.Planets && Planets.RESOURCES[k]; return html(k, size || 20, (R && R.color) || '#888'); };
  function draw(ctx, k, x, y, size) { // centered at x, y
    const m = MAP[k]; if (!m || !m.sh.img.complete || !m.sh.img.naturalWidth) return false;
    const { sh, i } = m;
    ctx.drawImage(sh.img, (i % sh.cols) * S, Math.floor(i / sh.cols) * S, S, S, x - size / 2, y - size / 2, size, size);
    return true;
  }
  window.Icons = { has, html, dot, draw, KEYS: Object.keys(MAP) };
})();
