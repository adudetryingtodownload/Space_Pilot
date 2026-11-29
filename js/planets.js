// planets.js — what's ON each planet: conditions, gear needed, shops, resources, aliens.
// Plus the catalog of everything you can buy. SHARED + deterministic (same seed => same planet).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else root.Planets = factory(root.World);
})(this, function (World) {
  'use strict';
  const { hash2, mulberry32 } = World;

  // ---------------- resources ----------------
  // tool: 'hand' = pick up by hand, 'drill' = needs a Mining Drill
  const RESOURCES = {
    iron:    { name: 'Iron Ore',     base: 14,  tool: 'drill', tier: 1, color: '#9aa3ad' },
    copper:  { name: 'Copper Ore',   base: 20,  tool: 'drill', tier: 1, color: '#d9824a' },
    gold:    { name: 'Gold Ore',     base: 70,  tool: 'drill', tier: 3, color: '#ffd24a' },
    crystal: { name: 'Crystals',     base: 48,  tool: 'drill', tier: 2, color: '#7af0ff' },
    ice:     { name: 'Water Ice',    base: 9,   tool: 'hand',  tier: 1, color: '#cfefff' },
    helium:  { name: 'Helium-3',     base: 36,  tool: 'hand',  tier: 2, color: '#b9a0ff' },
    spores:  { name: 'Glow Spores',  base: 32,  tool: 'hand',  tier: 2, color: '#c46cff' },
    kelp:    { name: 'Sea Kelp',     base: 11,  tool: 'hand',  tier: 1, color: '#3ec08a' },
    herbs:   { name: 'Wild Herbs',   base: 15,  tool: 'hand',  tier: 1, color: '#7ed957' },
    relic:   { name: 'Relic Shards',  base: 160, tool: 'hand',  tier: 3, color: '#ff9af0' },
    hide:    { name: 'Alien Hide',   base: 42,  tool: 'hand',  tier: 1, color: '#c9a06a' },
    contraband: { name: 'Contraband', base: 130, tool: 'hand', tier: 3, color: '#ff9a3d' }, // only from smugglers
    voidcrystal: { name: 'Void Crystal', base: 260, tool: 'drill', tier: 3, color: '#8a6bff' }, // rare; refine into warp cells at home
    // --- more raw materials (each planet type has its own extras; tier 3–4 only far from Haven) ---
    silicon:     { name: 'Silicon',        base: 18,  tool: 'drill', tier: 1, color: '#c9bfa6' },
    sulfur:      { name: 'Sulfur',         base: 16,  tool: 'hand',  tier: 1, color: '#e8e14a', look: 'bulbs' },
    coral:       { name: 'Living Coral',   base: 24,  tool: 'hand',  tier: 1, color: '#ff8f7a', look: 'plant' },
    titanium:    { name: 'Titanium',       base: 55,  tool: 'drill', tier: 2, color: '#b8c7d6' },
    obsidian:    { name: 'Obsidian',       base: 42,  tool: 'drill', tier: 2, color: '#6a5a8a', look: 'crystal' },
    pearls:      { name: 'Moon Pearls',    base: 62,  tool: 'hand',  tier: 2, color: '#f4ecff', look: 'bulbs' },
    amber:       { name: 'Amber',          base: 54,  tool: 'hand',  tier: 2, color: '#ffb347', look: 'bulbs' },
    frostlotus:  { name: 'Frost Lotus',    base: 78,  tool: 'hand',  tier: 2, color: '#a8e8ff', look: 'plant' },
    uranium:     { name: 'Uranium',        base: 125, tool: 'drill', tier: 3, color: '#8cff6a' },
    platinum:    { name: 'Platinum',       base: 145, tool: 'drill', tier: 3, color: '#e6e8f0' },
    diamonds:    { name: 'Raw Diamonds',   base: 195, tool: 'drill', tier: 3, color: '#e8fbff', look: 'crystal' },
    plasmagel:   { name: 'Plasma Gel',     base: 155, tool: 'hand',  tier: 3, color: '#ff6ad5', look: 'bulbs' },
    darkmatter:  { name: 'Dark Matter',    base: 430, tool: 'drill', tier: 4, color: '#7a5aff', look: 'crystal' },
    aetherbloom: { name: 'Aether Bloom',   base: 390, tool: 'hand',  tier: 4, color: '#ffe9a8', look: 'plant' },
    // --- from the newer world types ---
    scrap:       { name: 'Salvage Scrap',  base: 30,  tool: 'hand',  tier: 1, color: '#a8b0bc' },
    mycelium:    { name: 'Glowcap Mycelium', base: 34, tool: 'hand', tier: 1, color: '#ff9af0', look: 'plant' },
    cryocrystal: { name: 'Cryo Crystal',   base: 72,  tool: 'drill', tier: 2, color: '#bff4ff', look: 'crystal' },
    orchid:      { name: 'Ghost Orchid',   base: 88,  tool: 'hand',  tier: 2, color: '#f0c0ff', look: 'plant' },
    magmacore:   { name: 'Magma Core',     base: 185, tool: 'lance', tier: 3, color: '#ff6a1a', look: 'crystal' },
    stormcell:   { name: 'Storm Cell',     base: 210, tool: 'hand',  tier: 3, color: '#d8e0ff', look: 'bulbs' },
    alloy:       { name: 'Ancient Alloy',  base: 240, tool: 'lance', tier: 3, color: '#ffd27a', look: 'crystal' },
    heartseed:   { name: 'Heartseed',      base: 260, tool: 'hand',  tier: 3, color: '#ff6a9a', look: 'bulbs' },
    lichen:      { name: 'Snow Lichen',    base: 22,  tool: 'hand',  tier: 1, color: '#d8f0e0', look: 'plant' },
    vinesilk:    { name: 'Vine Silk',      base: 26,  tool: 'hand',  tier: 1, color: '#b8e07a', look: 'plant' },
    resin:       { name: 'Jungle Resin',   base: 58,  tool: 'hand',  tier: 2, color: '#e0a030', look: 'bulbs' },
    powercell:   { name: 'Power Cell',     base: 64,  tool: 'hand',  tier: 2, color: '#7affd0' },
    truffle:     { name: 'Spore Truffle',  base: 70,  tool: 'hand',  tier: 2, color: '#a87a5a', look: 'bulbs' },
    prism:       { name: 'Prism Shard',    base: 84,  tool: 'drill', tier: 2, color: '#e8c8ff', look: 'crystal' },
    fireopal:    { name: 'Fire Opal',      base: 95,  tool: 'drill', tier: 2, color: '#ff7a3a', look: 'crystal' },
    ichor:       { name: 'Living Ichor',   base: 96,  tool: 'hand',  tier: 2, color: '#ff4a7a', look: 'bulbs' },
    circuit:     { name: 'Ancient Circuit', base: 110, tool: 'hand', tier: 2, color: '#ffd27a' },
    isotope:     { name: 'Isotope Gel',    base: 135, tool: 'hand',  tier: 3, color: '#a8ff3a', look: 'bulbs' },
    thunderglass: { name: 'Thunder Glass', base: 150, tool: 'lance', tier: 3, color: '#c8d8ff', look: 'crystal' },
    datacore:    { name: 'Data Core',      base: 280, tool: 'hand',  tier: 3, color: '#4ad0ff' },
    gravshard:   { name: 'Gravity Shard',  base: 320, tool: 'lance', tier: 3, color: '#9a7aff', look: 'crystal' },
    // --- trade goods: only bought and sold at spaceports (see ECONOMIES) ---
    rations:     { name: 'Food Rations',   base: 30,  tool: 'trade', tier: 1, color: '#e0c28a', good: true },
    textiles:    { name: 'Textiles',       base: 48,  tool: 'trade', tier: 1, color: '#d8a0c8', good: true },
    spice:       { name: 'Star Spice',     base: 115, tool: 'trade', tier: 2, color: '#e07a3a', good: true },
    machinery:   { name: 'Machinery',      base: 95,  tool: 'trade', tier: 2, color: '#a0a8b8', good: true },
    medicine:    { name: 'Medicine',       base: 110, tool: 'trade', tier: 2, color: '#ff6a6a', good: true },
    electronics: { name: 'Electronics',    base: 145, tool: 'trade', tier: 2, color: '#6ad0ff', good: true },
    weaponparts: { name: 'Weapon Parts',   base: 170, tool: 'trade', tier: 2, color: '#c06060', good: true },
    luxuries:    { name: 'Luxury Goods',   base: 235, tool: 'trade', tier: 3, color: '#ffd700', good: true },
    robotics:    { name: 'Robotics',       base: 265, tool: 'trade', tier: 3, color: '#8affd0', good: true },
    artwork:     { name: 'Alien Artwork',  base: 320, tool: 'trade', tier: 3, color: '#d0a0ff', good: true },
    holovids:    { name: 'Holo-Vids',      base: 120, tool: 'trade', tier: 2, color: '#ff9af0', good: true },
    stimpacks:   { name: 'Stim Packs',     base: 140, tool: 'trade', tier: 2, color: '#ff5a5a', good: true },
    fusioncells: { name: 'Fusion Cells',   base: 180, tool: 'trade', tier: 2, color: '#ffe14a', good: true },
    terraform:   { name: 'Terraform Kits', base: 300, tool: 'trade', tier: 3, color: '#5ee08a', good: true },
  };
  // the original 13 resources: their market prices use the planet's main dice (so old planets don't change)
  const ORIG_RES = ['iron', 'copper', 'gold', 'crystal', 'ice', 'helium', 'spores', 'kelp', 'herbs', 'relic', 'hide', 'contraband', 'voidcrystal'];
  // extra raw materials per planet type (1–2 picked per planet)
  const EXTRA = [
    ['titanium', 'silicon', 'platinum', 'frostlotus'],             // ringed giant
    ['sulfur', 'obsidian', 'uranium', 'plasmagel'],                // hot gas giant
    ['coral', 'pearls', 'frostlotus', 'amber', 'plasmagel'],       // ocean
    ['sulfur', 'plasmagel', 'uranium', 'amber'],                   // toxic
    ['titanium', 'silicon', 'platinum', 'diamonds', 'uranium'],    // barren
    ['amber', 'silicon', 'titanium', 'coral', 'diamonds'],         // terran
    ['fireopal', 'copper', 'gold', 'magmacore', 'uranium'],        // lava
    ['lichen', 'frostlotus', 'pearls', 'platinum'],                // ice
    ['vinesilk', 'resin', 'amber', 'coral', 'plasmagel'],          // jungle
    ['prism', 'obsidian', 'diamonds', 'voidcrystal'],              // crystal
    ['titanium', 'silicon', 'thunderglass', 'platinum'],           // storm
    ['titanium', 'obsidian', 'isotope', 'plasmagel'],              // radioactive
    ['truffle', 'orchid', 'amber', 'plasmagel'],                   // fungal
    ['circuit', 'gold', 'datacore', 'platinum'],                   // ruin
    ['ichor', 'orchid', 'pearls', 'plasmagel'],                    // living
    ['obsidian', 'gravshard', 'voidcrystal', 'diamonds'],          // shattered
    ['powercell', 'circuit', 'datacore', 'uranium'],               // derelict station
  ];
  // what a spaceport's economy makes (cheap, buyable) and wants (pays well for)
  const ECONOMIES = {
    hub:        { name: 'Trade Hub',     produces: ['rations', 'machinery', 'medicine', 'stimpacks'], wants: ['luxuries', 'spice', 'holovids'] },
    agri:       { name: 'Agricultural',  produces: ['rations', 'textiles', 'spice'], wants: ['machinery', 'medicine', 'electronics', 'silicon', 'terraform', 'fusioncells'] },
    mining:     { name: 'Mining',        produces: ['machinery'], wants: ['rations', 'medicine', 'luxuries', 'textiles', 'stimpacks', 'fusioncells', 'holovids'] },
    industrial: { name: 'Industrial',    produces: ['machinery', 'weaponparts', 'electronics', 'fusioncells'], wants: ['rations', 'iron', 'copper', 'titanium', 'silicon', 'uranium', 'scrap', 'magmacore', 'powercell', 'fireopal', 'stimpacks'] },
    hightech:   { name: 'High-Tech',     produces: ['electronics', 'robotics', 'medicine', 'terraform'], wants: ['crystal', 'gold', 'platinum', 'diamonds', 'luxuries', 'darkmatter', 'cryocrystal', 'stormcell', 'alloy', 'prism', 'thunderglass', 'datacore', 'gravshard', 'circuit', 'isotope'] },
    frontier:   { name: 'Frontier',      produces: [], wants: ['rations', 'medicine', 'weaponparts', 'machinery', 'robotics', 'terraform', 'stimpacks', 'fusioncells'] },
    resort:     { name: 'Resort',        produces: ['luxuries', 'artwork', 'spice', 'holovids'], wants: ['rations', 'textiles', 'pearls', 'amber', 'frostlotus', 'aetherbloom', 'orchid', 'heartseed', 'fireopal', 'truffle', 'resin', 'vinesilk'] },
  };
  const ECON_BY_TYPE = [
    ['mining', 'industrial', 'frontier'],          // ringed giant
    ['mining', 'industrial'],                      // hot gas giant
    ['agri', 'resort', 'agri'],                    // ocean
    ['mining', 'hightech', 'frontier'],            // toxic
    ['mining', 'frontier', 'industrial'],          // barren
    ['agri', 'hightech', 'resort', 'industrial'],  // terran
    ['mining', 'industrial'], ['mining', 'frontier', 'hightech'], ['agri', 'resort'], ['hightech', 'mining'],
    ['frontier', 'industrial'], ['mining', 'frontier'], ['agri', 'frontier'], ['frontier', 'hightech'],
    ['resort', 'frontier'], ['mining', 'frontier'], ['industrial', 'hightech', 'frontier'], // lava … station
  ];

  // planet type index -> native resources (see World.PLANET_TYPES)
  const NATIVE = [
    ['iron', 'helium', 'crystal'],   // ringed giant
    ['copper', 'gold', 'crystal'],   // gas giant (hot)
    ['ice', 'kelp', 'copper'],       // ocean
    ['spores', 'crystal', 'gold'],   // toxic
    ['iron', 'ice', 'helium'],       // barren moon
    ['herbs', 'iron', 'copper'],     // terran
    ['obsidian', 'sulfur', 'iron'],  // lava
    ['ice', 'cryocrystal', 'helium'],// ice
    ['herbs', 'kelp', 'orchid'],     // jungle
    ['crystal', 'cryocrystal', 'silicon'], // crystal
    ['helium', 'stormcell', 'ice'],  // storm
    ['uranium', 'sulfur', 'iron'],   // radioactive
    ['spores', 'mycelium', 'herbs'], // fungal
    ['scrap', 'alloy', 'iron'],      // ruin
    ['heartseed', 'herbs', 'amber'], // living
    ['platinum', 'titanium', 'crystal'], // shattered
    ['scrap', 'alloy', 'copper'],    // derelict station
  ];

  // ---------------- hazards & gear ----------------
  const HAZARDS = {
    vacuum:  { name: 'No breathable air', gear: 'vacsuit' },
    toxic:   { name: 'Toxic atmosphere',  gear: 'hazmat' },
    heat:    { name: 'Extreme heat',      gear: 'thermal' },
    cold:    { name: 'Extreme cold',      gear: 'thermal' },
    gravity: { name: 'Crushing gravity',  gear: 'gravboots' },
    radiation: { name: 'Deadly radiation', gear: 'radsuit' },
    magma:     { name: 'Lava fields',       gear: 'magmasuit' },
    deepcold:  { name: 'Deep freeze',       gear: 'cryosuit' },
    static:    { name: 'Electrical storms', gear: 'stormsuit' },
    spores:    { name: 'Spore clouds',      gear: 'sporemask' },
    acid:      { name: 'Acidic mist',       gear: 'biosuit' },
    resonance: { name: 'Crystal resonance', gear: 'resohelm' },
    void:      { name: 'Void exposure',     gear: 'voidsuit' },
  };

  // ---------------- shop catalog ----------------
  // shop: which shop sells it. kind: what buying it does (see Profile.buy)
  const ITEMS = {
    // Outfitter — pilot gear
    vacsuit:   { shop: 'outfitter', name: 'Vacuum Suit',   price: 400, kind: 'gear', desc: 'Sealed suit with air supply. Survive planets with no atmosphere.' },
    hazmat:    { shop: 'outfitter', name: 'Hazmat Suit',   price: 550, kind: 'gear', desc: 'Filters toxic atmospheres.' },
    thermal:   { shop: 'outfitter', name: 'Thermal Suit',  price: 500, kind: 'gear', desc: 'Insulated for scorching heat and deep freeze.' },
    radsuit: { shop: 'outfitter', name: 'Rad Suit', price: 700, kind: 'gear', minDist: 8000, desc: 'Lead-lined suit. Survive radioactive worlds.' },
    sporemask: { shop: 'outfitter', name: 'Spore Filter Mask', price: 450, kind: 'gear', desc: 'Rebreather that strains out spores. Needed on fungal worlds.' },
    cryosuit:  { shop: 'outfitter', name: 'Cryo Suit', price: 800, kind: 'gear', desc: 'Heated deep-freeze suit. Needed on ice worlds (a Thermal Suit is not enough).' },
    magmasuit: { shop: 'outfitter', name: 'Magma Suit', price: 950, kind: 'gear', desc: 'Heat-shielded hardsuit for lava worlds. Lava pools only singe you (75% less burn).' },
    resohelm:  { shop: 'outfitter', name: 'Resonance Helm', price: 750, kind: 'gear', minDist: 6000, desc: 'Dampens the maddening hum of crystal worlds.' },
    stormsuit: { shop: 'outfitter', name: 'Insulated Storm Suit', price: 900, kind: 'gear', minDist: 5000, desc: 'Grounded suit for storm worlds. Lightning strikes do half damage.' },
    biosuit:   { shop: 'outfitter', name: 'Bio-Seal Suit', price: 1400, kind: 'gear', minDist: 22000, desc: 'Sealed against the acidic breath of living worlds.' },
    voidsuit:  { shop: 'outfitter', name: 'Void Suit', price: 2200, kind: 'gear', minDist: 30000, desc: 'Phase-lined suit. Survive the raw void exposure of shattered worlds.' },
    cleats:    { shop: 'outfitter', name: 'Ice Cleats', price: 300, kind: 'gear', desc: 'Spiked boots. No more sliding on ice worlds.' },
    lightningrod: { shop: 'outfitter', name: 'Lightning Rod Pack', price: 1200, kind: 'gear', minDist: 5000, desc: 'Draws lightning away from you: strikes land near you far less often.' },
    gravboots: { shop: 'outfitter', name: 'Grav Boots',    price: 450, kind: 'gear', desc: 'Lets you walk on crushing high-gravity worlds.' },
    vest:      { shop: 'outfitter', name: 'Armored Vest',  price: 350, kind: 'gear', desc: '+50 pilot health on the surface.' },
    boosters:  { shop: 'outfitter', name: 'Sprint Boosters', price: 300, kind: 'gear', desc: 'Move 30% faster on foot.' },
    armorplate: { shop: 'outfitter', name: 'Combat Armor', price: 3500, kind: 'gear', minDist: 18000, desc: '+120 pilot health on the surface. Only outfitters out past 18k stock it.' },
    pack:      { shop: 'outfitter', name: 'Bigger Pack', price: 250, kind: 'ship', max: 6, near: 3, desc: 'Carry more on foot: +6 pack space per level (base 8). Pack contents go into the ship hold when you load them.' },
    // Armory — pilot weapons
    pulse:     { shop: 'armory', name: 'Pulse Rifle',   price: 600, kind: 'weapon', desc: 'Fires faster and hits twice as hard as the blaster.' },
    scatter:   { shop: 'armory', name: 'Scatter Gun',   price: 900, kind: 'weapon', desc: 'Blasts 5 pellets in a spread. Great up close.' },
    needler:   { shop: 'armory', name: 'Needler SMG',   price: 1400, kind: 'weapon', stock: 0.6, desc: 'Sprays fast, light needles. Hold the trigger.' },
    ion:       { shop: 'armory', name: 'Ion Blaster',   price: 1900, kind: 'weapon', minDist: 8000, desc: 'Heavy charged bolts: 3× blaster damage.' },
    marksman:  { shop: 'armory', name: 'Marksman Rifle', price: 2800, kind: 'weapon', minDist: 12000, desc: 'Slow, huge damage, and the round punches through every creature in a line.' },
    grenade:   { shop: 'armory', name: 'Grenade Launcher', price: 3400, kind: 'weapon', minDist: 15000, desc: 'Lobs explosive grenades that hit everything nearby. Great against packs.' },
    plasmashot: { shop: 'armory', name: 'Plasma Shotgun', price: 4600, kind: 'weapon', minDist: 25000, desc: '7 plasma pellets in a wide spread. Devastating up close.' },
    heavyrep:  { shop: 'armory', name: 'Heavy Repeater', price: 6800, kind: 'weapon', minDist: 40000, stock: 0.7, desc: 'Fast and hard-hitting. Only deep-space armories carry it.' },
    singularity: { shop: 'armory', name: 'Singularity Lobber', price: 9800, kind: 'weapon', minDist: 60000, stock: 0.6, desc: 'Fires tiny collapsing stars with a massive blast radius.' },
    // Tool shop
    drill:     { shop: 'tools', name: 'Mining Drill',  price: 400, kind: 'tool', desc: 'Required to mine ore and crystals.' },
    plasma:    { shop: 'tools', name: 'Plasma Drill',  price: 1200, kind: 'tool', desc: 'Mines 3x faster. Includes drill function.' },
    thermallance: { shop: 'tools', name: 'Thermal Lance', price: 2200, kind: 'tool', minDist: 5000, desc: 'Cutting torch for the toughest materials: Magma Core, Ancient Alloy, Thunder Glass and Gravity Shards.' },
    scanner:   { shop: 'tools', name: 'Bio-Scanner',   price: 350, kind: 'tool', desc: 'Handheld. Shows every resource and lifeform on your surface radar.' },
    // Shipyard — ship upgrades (levels)
    engine:    { shop: 'shipyard', name: 'Engine Upgrade',    price: 500, kind: 'ship', max: 10, near: 3, desc: '+15% thrust and top speed for levels 1–3, then +7% per level up to 10.' },
    thrusters: { shop: 'shipyard', name: 'Maneuver Thrusters', price: 400, kind: 'ship', max: 10, near: 3, desc: '+15% turn rate for levels 1–3, then +7% per level up to 10.' },
    cannons:   { shop: 'shipyard', name: 'Cannon Upgrade',    price: 600, kind: 'ship', max: 10, near: 3, desc: 'Guns fire 15% faster for levels 1–3, then 7% per level up to 10.' },
    hull:      { shop: 'shipyard', name: 'Hull Plating',      price: 550, kind: 'ship', max: 10, near: 3, desc: '+30 hull per level.' },
    cargo:     { shop: 'shipyard', name: 'Cargo Bay Expansion', price: 450, kind: 'ship', max: 12, near: 4, desc: '+40 ship hold space per level (base 60).' },
    // ship weapons (Space = primary, F = secondary)
    sw_laser:   { shop: 'shipyard', group: 'weapon', name: 'Pulse Laser',   price: 1200, kind: 'shipweapon', desc: 'Very fast, light hits. Great for chasing nimble ships.' },
    sw_cannon:  { shop: 'shipyard', group: 'weapon', name: 'Heavy Cannon',  price: 1600, kind: 'shipweapon', desc: 'Slow, punchy shells — 4x blaster damage per hit.' },
    sw_flak:    { shop: 'shipyard', group: 'weapon', name: 'Flak Scatter',  price: 1400, kind: 'shipweapon', desc: 'Short-range 5-shot spread. Shreds anything up close.' },
    sw_rail:    { shop: 'shipyard', group: 'weapon', name: 'Railgun',       price: 3200, kind: 'shipweapon', desc: 'Slow-charging hypervelocity slug that pierces every ship in a line.' },
    sw_gatling: { shop: 'shipyard', group: 'weapon', name: 'Gatling Blaster', price: 2600, kind: 'shipweapon', minDist: 10000, desc: 'A hail of fast blaster rounds. Hold Space and hose them down.' },
    sw_storm:   { shop: 'shipyard', group: 'weapon', name: 'Storm Laser Array', price: 4200, kind: 'shipweapon', minDist: 20000, desc: 'Three rapid lasers in a fan. Hard to dodge.' },
    sw_plasma:  { shop: 'shipyard', group: 'weapon', name: 'Plasma Lance',  price: 5600, kind: 'shipweapon', minDist: 30000, desc: 'Heavy plasma bolts that punch through ships in a line.' },
    sw_hellfire: { shop: 'shipyard', group: 'weapon', name: 'Hellfire Flak', price: 6400, kind: 'shipweapon', minDist: 35000, stock: 0.7, desc: 'A 9-shot wall of burning flak. Nothing survives point-blank.' },
    sw_ion:     { shop: 'shipyard', group: 'weapon', name: 'Ion Cannon',    price: 9200, kind: 'shipweapon', minDist: 50000, stock: 0.6, desc: 'A devastating piercing beam-slug. Built for boss fights.' },
    sw_missile: { shop: 'shipyard', group: 'secondary', name: 'Missile Rack', price: 1500, kind: 'shipweapon', desc: 'Homing missiles. Fly at your locked target (or the nearest enemy). Uses missiles.' },
    sw_torpedo: { shop: 'shipyard', group: 'secondary', name: 'Torpedo Bay', price: 2400, kind: 'shipweapon', desc: 'Slow, devastating torpedo with a big blast radius. Uses torpedoes.' },
    sw_mines:   { shop: 'shipyard', group: 'secondary', name: 'Mine Layer',  price: 1100, kind: 'shipweapon', desc: 'Drops proximity mines behind you. Perfect when you\'re being chased. Uses mines.' },
    sw_emp:     { shop: 'shipyard', group: 'secondary', name: 'EMP Pulse',   price: 2000, kind: 'shipweapon', desc: 'Shuts down every nearby ship\'s engines and guns for a few seconds. Uses EMP charges.' },
    sw_swarm:   { shop: 'shipyard', group: 'secondary', name: 'Swarm Pods',  price: 4400, kind: 'shipweapon', minDist: 20000, desc: 'Launches 4 homing mini-missiles at once. Uses 2 missiles per volley.' },
    sw_nova:    { shop: 'shipyard', group: 'secondary', name: 'Nova Torpedo', price: 9500, kind: 'shipweapon', minDist: 45000, stock: 0.7, desc: 'A torpedo with a gigantic blast. Uses 2 torpedoes. Keep your distance.' },
    // ammo packs
    ammo_missile: { shop: 'shipyard', group: 'ammo', name: 'Missiles ×6',      price: 240, kind: 'ammo', ammo: 'missile', pack: 6, desc: 'Ammo for the Missile Rack.' },
    ammo_torpedo: { shop: 'shipyard', group: 'ammo', name: 'Torpedoes ×2',     price: 300, kind: 'ammo', ammo: 'torpedo', pack: 2, desc: 'Ammo for the Torpedo Bay.' },
    ammo_mine:    { shop: 'shipyard', group: 'ammo', name: 'Mines ×4',         price: 160, kind: 'ammo', ammo: 'mine', pack: 4, desc: 'Ammo for the Mine Layer.' },
    ammo_emp:     { shop: 'shipyard', group: 'ammo', name: 'EMP Charge ×1',    price: 250, kind: 'ammo', ammo: 'emp', pack: 1, desc: 'Ammo for the EMP Pulse.' },
    // defenses
    shield:      { shop: 'shipyard', group: 'defense', name: 'Shield Generator', price: 1500, kind: 'ship', max: 6, near: 3, desc: 'Energy shield that soaks damage before your hull and recharges when you avoid hits for 3s. 40 / 70 / 100 / 135 / 175 / 220 points.' },
    pointdef:    { shop: 'shipyard', group: 'defense', name: 'Point Defense Turret', price: 1800, kind: 'ship', max: 4, near: 2, desc: 'Automatically shoots down incoming fire. 25% / 45% / 58% / 68% of shots intercepted.' },
    afterburner: { shop: 'shipyard', group: 'defense', name: 'Afterburner', price: 1300, kind: 'module', desc: 'Hold Shift for a 2.5s burst of speed. 8s cooldown.' },
    // long-range travel
    wingman:     { shop: 'shipyard', group: 'fleet', name: 'Hire Wingman', price: 3000, kind: 'wingman', max: 3, desc: 'A pilot and ship that join your fleet. Press G to lock them into formation (they fire when you fire) or let them fly free and hunt. Bring them into a boss battle in fleet mode: the boss is twice as strong, but you\'re not alone.' },
    warpdrive:   { shop: 'shipyard', group: 'warp', name: 'Warp Drive', price: 4000, kind: 'ship', max: 3, near: 1, desc: 'Jump to a planet marked for travel (J). Each jump burns 1 warp cell. Range 50k, Mk2: 120k, Mk3: 250k.' },
    fueltank:    { shop: 'shipyard', group: 'warp', name: 'Warp Cell Tank', price: 1500, kind: 'ship', max: 5, near: 2, desc: 'Carry 3 more warp cells per level (base 3).' },
    shipscan:  { shop: 'shipyard', name: 'Planet Scanner',    price: 700, kind: 'ship', max: 2, desc: 'Mk2: reveals hazards and resources. Mk3: detects lifeforms and settlements. Each Mk scans farther and faster.' },
  };
  // ---------------- things you can only FIND (in ancient ruins) ----------------
  // tier = how far out you need to be (1 near Haven ... 4 deep space)
  const FOUND = {
    hullcrystal: { kind: 'module', tier: 1, name: 'Living Hull Crystal',  desc: '+3 ship hull. It slowly grows back when scratched.' },
    lance:       { kind: 'weapon', tier: 2, name: 'Precursor Lance',      desc: 'Ancient beam rifle. Shots pierce through every creature in a line.' },
    repeater:    { kind: 'weapon', tier: 2, name: 'Void Repeater',        desc: 'Hums with stolen starlight. Extremely fast fire.' },
    phasevest:   { kind: 'gear',   tier: 2, name: 'Phase-Weave Vest',     desc: '+100 pilot health on the surface.' },
    enginecore:  { kind: 'module', tier: 2, name: 'Ancient Engine Core',  desc: '+25% ship thrust and top speed.' },
    scanlens:    { kind: 'module', tier: 2, name: 'Seer Lens',            desc: '+50% planet scanner range.' },
    nova:        { kind: 'weapon', tier: 3, name: 'Nova Launcher',        desc: 'Lobs miniature stars that explode, hitting everything nearby.' },
    exosuit:     { kind: 'gear',   tier: 3, name: 'Precursor Exosuit',    desc: 'Protects against every planetary hazard at once.' },
  };
  // One of each exists in the whole universe, hidden on a planet roughly `dist` from Haven.
  const UNIQUES = {
    starheart: { kind: 'trophy', dist: 30000,  value: 40000,  name: 'The Starheart',            desc: 'A still-beating crystal heart said to have been cut from a dying star.' },
    ember:     { kind: 'weapon', dist: 42000,  value: 0,      name: 'Ember of Vael',            desc: 'Legendary sidearm. Fast, piercing bolts of white fire.' },
    compass:   { kind: 'module', dist: 55000,  value: 0,      name: 'Hollow Sun Compass',       desc: 'Doubles planet scanner range and halves scan time.' },
    crown:     { kind: 'trophy', dist: 68000,  value: 65000,  name: 'Crown of the First Pilots', desc: 'Worn by whoever first crossed the void. Collectors would kill for it.' },
    shroud:    { kind: 'gear',   dist: 82000,  value: 0,      name: "Wanderer's Shroud",        desc: 'Protects against every hazard and grants +150 pilot health.' },
    leviathan: { kind: 'module', dist: 96000,  value: 0,      name: 'Leviathan Drive',          desc: '+50% ship thrust and top speed.' },
    choir:     { kind: 'trophy', dist: 115000, value: 120000, name: 'The Silent Choir',         desc: 'Seven stones that sing when no one is listening.' },
    worldseed: { kind: 'trophy', dist: 140000, value: 250000, name: 'The Worldseed',            desc: 'Legends say a single seed grew the first habitable world.' },
  };

  let uniqueSites = null, uniqueSeed = null, uniquePos = {};
  function getUniqueSites(seed) {
    if (uniqueSites && uniqueSeed === seed) return uniqueSites;
    uniqueSites = {}; uniquePos = {}; uniqueSeed = seed;
    const U = new World.Universe(seed);
    Object.keys(UNIQUES).forEach((key, i) => {
      const r = mulberry32(hash2(i, 99, seed + 31337));
      const a = r() * Math.PI * 2, x = Math.cos(a) * UNIQUES[key].dist, y = Math.sin(a) * UNIQUES[key].dist;
      const ps = U.planetsNear(x, y, 9000).filter((p) => !uniqueSites[p.id]);
      ps.sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y));
      if (ps[0]) { uniqueSites[ps[0].id] = key; uniquePos[ps[0].id] = { x: ps[0].x, y: ps[0].y }; }
    });
    return uniqueSites;
  }
  // What a shop on this planet sells: better gear and higher upgrade levels only out in deep space,
  // and some items are only stocked at some shops. { sold, maxLevel, where }
  const LEVEL_STEP = 12000; // each 12k from Haven unlocks one more upgrade level at shipyards
  function stockFor(planet, k) {
    const it = ITEMS[k], dist = Math.hypot(planet.x, planet.y);
    if (it.minDist && dist < it.minDist) return { sold: false, where: `Sold ${Math.round(it.minDist / 1000)}k+ from Haven` };
    if (it.stock && planet.id !== '0:0') {
      const h = [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 17);
      if (mulberry32(hash2(planet.x | 0, planet.y | 0, h))() > it.stock) return { sold: false, where: 'Not stocked here' };
    }
    const maxLevel = it.kind === 'ship' && it.near ? Math.min(it.max, it.near + Math.floor(dist / LEVEL_STEP)) : it.max;
    return { sold: true, maxLevel, nextAt: it.near && maxLevel < it.max ? (maxLevel - it.near + 1) * LEVEL_STEP : null };
  }
  // [{ id, key, x, y }] for every one-of-a-kind relic site
  function uniqueSiteList(seed) { getUniqueSites(seed); return Object.entries(uniqueSites).map(([id, key]) => ({ id, key, x: uniquePos[id].x, y: uniquePos[id].y })); }

  const ART_A = ['Humming', 'Fractured', 'Gilded', 'Whispering', 'Obsidian', 'Radiant', 'Hollow', 'Coiled', 'Weeping', 'Silent', 'Burning', 'Frozen'];
  const ART_B = ['Star', 'Void', 'Bone', 'Glass', 'Iron', 'Sun', 'Moon', 'Storm', 'Ember', 'Tide'];
  const ART_C = ['Idol', 'Tablet', 'Orb', 'Mask', 'Key', 'Reliquary', 'Codex', 'Totem', 'Lantern', 'Sigil'];
  const TIER_VALUE = [0, 350, 1000, 2600, 6500];

  // What's inside a planet's ruins (deterministic per planet)
  function rollLoot(det) {
    const ru = det.ruins;
    if (ru.unique) { const u = UNIQUES[ru.unique]; return { unique: ru.unique, kind: u.kind, name: u.name, desc: u.desc, value: u.value }; }
    const r = mulberry32(det.surfaceSeed ^ 0x5bd1e995);
    const pool = Object.keys(FOUND).filter((k) => FOUND[k].tier <= ru.tier);
    if (r() < 0.35) {
      const k = pool[(r() * pool.length) | 0];
      return { item: k, kind: FOUND[k].kind, name: FOUND[k].name, desc: FOUND[k].desc, value: TIER_VALUE[ru.tier] };
    }
    const name = ART_A[(r() * ART_A.length) | 0] + ' ' + ART_B[(r() * ART_B.length) | 0] + ' ' + ART_C[(r() * ART_C.length) | 0];
    return { kind: 'artifact', name, desc: 'An ancient artifact of unknown purpose.', value: Math.round(TIER_VALUE[ru.tier] * (0.8 + r() * 0.6)) };
  }

  const SHOPS = {
    market:    'Market',
    shipyard:  'Shipyard',
    outfitter: 'Outfitter',
    armory:    'Armory',
    tools:     'Tool Shop',
  };

  // ---------------- aliens ----------------
  const ALIEN_A = ['Gl', 'Zr', 'Bl', 'Kw', 'Ox', 'Th', 'Mn', 'Vr', 'Sk', 'Qu'];
  const ALIEN_B = ['orp', 'ib', 'ax', 'oo', 'ent', 'ix', 'aal', 'urk', 'eem', 'ozz'];
  // Body types (art in assets/aliens). Picked with separate dice so planet generation never shifts.
  //   blob: code-drawn critter · mush: mushroom folk (5 bodies x many colorways) · stump: living stump (melee)
  //   rock: rock golem (slow, tough) · hive: hive drone (spits) · flower: carnivorous bloom (rooted, shoots seeds)
  //   bambook: ambush sprout (rooted trap that erupts when you get close; hostile only)
  const ALIEN_KINDS = {
    blob:    { label: 'blob creature' },
    mush:    { label: 'mushroom folk',     size: 15, hp: 0, spd: 1.0 },
    stump:   { label: 'living stump',      size: 22, hp: 4, spd: 0.6, melee: 1.4 },
    rock:    { label: 'rock golem',        size: 24, hp: 6, spd: 0.5, melee: 1.8 },
    hive:    { label: 'hive drone',        size: 18, hp: 1, spd: 0.8, ranged: true, shot: 'hive' },
    flower:  { label: 'carnivorous bloom', size: 20, hp: 2, spd: 0, ranged: true, rooted: true, shot: 'seed' },
    bambook: { label: 'ambush sprout',     size: 16, hp: 2, spd: 0, rooted: true, ambush: true, hostileOnly: true },
    slime:   { label: 'slime',             size: 14, hp: 0, spd: 0.9 },
    pplant:  { label: 'predator plant',    size: 18, hp: 2, spd: 0.8, melee: 1.3 },
    // drawn in code (js/codealien.js): every species gets its own seed, so no two look alike
    jelly:   { label: 'drift jelly',       size: 18, hp: 1, spd: 0.8, melee: 1.2, code: true },
    crab:    { label: 'shellback',         size: 20, hp: 4, spd: 0.85, melee: 1.6, code: true },
    moth:    { label: 'veilmoth',          size: 16, hp: 0, spd: 1.2, ranged: true, shot: 'dust', code: true },
    worm:    { label: 'burrow maw',        size: 18, hp: 3, spd: 0, rooted: true, ambush: true, hostileOnly: true, code: true },
    wisp:    { label: 'shard wisp',        size: 18, hp: 2, spd: 0.7, ranged: true, shot: 'shard', code: true },
    // humanoids (also code-drawn)
    greenman: { label: 'little green man', size: 14, hp: 0, spd: 1.1, ranged: true, shot: 'ray', code: true },
    reptoid:  { label: 'lizardfolk',       size: 18, hp: 3, spd: 1.0, melee: 1.5, code: true },
    cyclops:  { label: 'cyclops brute',    size: 24, hp: 6, spd: 0.6, melee: 2.0, code: true },
    mantis:   { label: 'mantid',           size: 16, hp: 1, spd: 1.4, melee: 1.4, code: true },
    salamander: { label: 'magma salamander', size: 18, hp: 3, spd: 0.9, melee: 1.7, code: true },
    yeti:     { label: 'frost brute',      size: 24, hp: 6, spd: 0.75, melee: 2.1, code: true },
    puffer:   { label: 'spore puffer',     size: 16, hp: 1, spd: 0.6, ranged: true, shot: 'dust', code: true },
    eel:      { label: 'storm eel',        size: 18, hp: 2, spd: 1.2, ranged: true, shot: 'bolt', code: true },
    drone:    { label: 'sentry drone',     size: 16, hp: 3, spd: 0.9, ranged: true, shot: 'laser', code: true },
    maw:      { label: 'flesh maw',        size: 20, hp: 4, spd: 0, rooted: true, ambush: true, hostileOnly: true, code: true },
    beetle:   { label: 'crystal beetle',   size: 20, hp: 5, spd: 0.9, melee: 1.7, code: true },
    mutant:   { label: 'rad mutant',       size: 18, hp: 3, spd: 1.0, ranged: true, shot: 'goo', melee: 1.4, code: true },
    voidray:  { label: 'void ray',         size: 20, hp: 3, spd: 1.1, ranged: true, shot: 'orb', code: true },
  };
  const MUSH_BODIES = ['dotcap', 'gillcap', 'mushmanflat', 'mushmanpointy', 'mushmanskullshroom'];
  // which body types live on which planet type (index = World.PLANET_TYPES): [kind, weight]
  const KIND_BY_TYPE = [
    [['blob', 3], ['rock', 3], ['hive', 1], ['slime', 1], ['wisp', 3], ['jelly', 1], ['greenman', 1]],                                  // ringed giant
    [['rock', 3], ['hive', 2], ['blob', 2], ['slime', 2], ['wisp', 2], ['moth', 1], ['cyclops', 1]],                                   // hot gas giant
    [['mush', 3], ['blob', 2], ['flower', 1], ['slime', 2], ['pplant', 1], ['jelly', 3], ['crab', 3], ['reptoid', 2], ['mantis', 1]],                 // ocean
    [['mush', 3], ['hive', 2], ['flower', 2], ['blob', 1], ['slime', 2], ['pplant', 2], ['moth', 2], ['worm', 2], ['jelly', 1], ['mantis', 2], ['reptoid', 1], ['greenman', 1]], // toxic
    [['rock', 4], ['blob', 2], ['slime', 1], ['worm', 3], ['crab', 2], ['wisp', 2], ['greenman', 2], ['cyclops', 2]],                                   // barren
    [['mush', 3], ['stump', 2], ['flower', 2], ['bambook', 2], ['blob', 1], ['slime', 2], ['pplant', 2], ['moth', 2], ['crab', 2], ['worm', 1], ['greenman', 2], ['reptoid', 2], ['cyclops', 1], ['mantis', 2]], // terran
    [['salamander', 6], ['rock', 3], ['slime', 3], ['hive', 1], ['wisp', 1], ['cyclops', 1], ['worm', 2]],    // lava
    [['yeti', 6], ['crab', 3], ['jelly', 2], ['rock', 2], ['wisp', 2], ['blob', 1], ['greenman', 1]],       // ice
    [['pplant', 3], ['flower', 3], ['bambook', 3], ['stump', 2], ['mantis', 3], ['reptoid', 3], ['moth', 2], ['maw', 2]], // jungle
    [['beetle', 6], ['wisp', 4], ['rock', 2], ['crab', 2], ['blob', 1]],                                     // crystal
    [['eel', 6], ['moth', 3], ['jelly', 3], ['wisp', 2], ['hive', 1], ['greenman', 1]],                      // storm
    [['mutant', 6], ['slime', 3], ['worm', 2], ['hive', 2], ['cyclops', 1], ['mantis', 1], ['blob', 1]],     // radioactive
    [['mush', 5], ['puffer', 6], ['moth', 2], ['slime', 2], ['pplant', 1], ['blob', 1]],                    // fungal
    [['drone', 4], ['rock', 2], ['wisp', 3], ['greenman', 2], ['cyclops', 2], ['reptoid', 2]],              // ruin
    [['maw', 6], ['pplant', 3], ['flower', 2], ['worm', 2], ['blob', 2], ['slime', 2], ['jelly', 1]],       // living
    [['voidray', 6], ['wisp', 4], ['rock', 2], ['moth', 2], ['cyclops', 1]],                                 // shattered
    [['drone', 6], ['greenman', 4], ['reptoid', 3], ['mantis', 2], ['cyclops', 1]],                          // derelict station
  ];
  const strHash = (str) => [...str].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7);
  function alienSpecies(r, hostile, planetType, opts) {
    const name = ALIEN_A[(r() * ALIEN_A.length) | 0] + ALIEN_B[(r() * ALIEN_B.length) | 0] + (r() < 0.5 ? 'i' : 'ans');
    const hue = hostile ? (r() * 40 + 340) % 360 : (80 + r() * 140) | 0;
    const sp = {
      name, hostile,
      hue,
      eyes: 1 + ((r() * 3) | 0),
      size: 16 + r() * 10,
      hp: hostile ? 3 + ((r() * 3) | 0) : 5,
      speed: hostile ? 110 + r() * 70 : 50,
      ranged: hostile && r() < 0.45, // some spit projectiles
    };
    // body type: its own dice
    const lr = mulberry32(strHash(name) ^ (hue * 7919) ^ (hostile ? 0x51 : 0x17) ^ ((planetType == null ? 9 : planetType) * 104729));
    let pool = opts && opts.kind ? [[opts.kind, 1]] : KIND_BY_TYPE[planetType == null ? (lr() * 6) | 0 : planetType].filter(([k]) => (hostile || !ALIEN_KINDS[k].hostileOnly) && !(opts && opts.mobile && ALIEN_KINDS[k].rooted));
    if (!pool.length) pool = [['blob', 1]];
    let roll = lr() * pool.reduce((a, [, w]) => a + w, 0), kind = pool[0][0];
    for (const [k, w] of pool) { if ((roll -= w) < 0) { kind = k; break; } }
    const K = ALIEN_KINDS[kind];
    sp.look = { kind, ci: (lr() * 1000) | 0, spore: (lr() * 13) | 0 };
    sp.kindLabel = K.label;
    if (kind === 'mush') { sp.look.body = MUSH_BODIES[(lr() * MUSH_BODIES.length) | 0]; sp.ranged = hostile && lr() < 0.5; sp.shot = 'spore'; }
    // slimes: lava slimes on hot/barren/ringed worlds, poison slimes on toxic ones, green elsewhere
    if (kind === 'slime') sp.look.body = [0, 1, 4, 6].includes(planetType) ? 'slime3' : [3, 11].includes(planetType) ? (lr() < 0.7 ? 'slime2' : 'slime1') : (lr() < 0.75 ? 'slime1' : 'slime2');
    if (kind === 'pplant') sp.look.body = 'plant' + (1 + ((lr() * 3) | 0));
    if (kind === 'slime' && sp.look.body === 'slime3') sp.melee = 1.5; // lava slimes burn
    if (K.code) sp.look.seed = (lr() * 2147483647) | 0; // code-drawn: the seed is the whole look
    if (kind !== 'blob' && kind !== 'mush') {
      sp.size = K.size; sp.hp += K.hp; sp.speed *= K.spd; sp.ranged = !!K.ranged; sp.shot = K.shot;
      if (K.rooted) sp.rooted = true; if (K.ambush) sp.ambush = true; if (K.melee) sp.melee = K.melee;
    } else if (kind === 'mush') sp.size = K.size;
    return sp;
  }

  // ---------------- space stations ----------------
  function stationDetails(planet, seed) {
    const r = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 8181)), tier = planet.tier || 1, prices = {};
    for (const k of Object.keys(RESOURCES)) {
      const R = RESOURCES[k], made = ECONOMIES.hub.produces.includes(k) || (tier >= 3 && ['electronics', 'robotics', 'fusioncells'].includes(k));
      prices[k] = R.good ? { sell: Math.round(R.base * (made ? 0.55 : 0.95 + r() * 0.3)), buy: made ? Math.round(R.base * (0.75 + r() * 0.1)) : null }
        : { sell: Math.max(1, Math.round(R.base * (1.0 + r() * 0.35))), buy: null };
    }
    return { station: true, tier, spaceport: true, shops: ['market', 'shipyard', 'outfitter', 'armory', 'tools'], priceMod: 0.95 + r() * 0.15, economy: 'hub',
      temp: 21, air: 'Pressurized', grav: 1, hazards: [], gearNeeded: [], resources: [], prices, aliens: [], ruins: null, guardian: null, boss: null, civ: null, cave: null,
      distFromHome: Math.hypot(planet.x, planet.y), surfaceSeed: hash2(planet.x | 0, planet.y | 0, seed + 777) };
  }
  // Upgrade Center mods (space stations only). Max level = the station's tier (and the mod's own max).
  const MODS = {
    reactor:    { group: 'ship', name: 'Overclocked Reactor', per: 'Ship guns fire 8% faster', base: 2500, max: 4 },
    weave:      { group: 'ship', name: 'Hull Armor Weave', per: '+12% max hull', base: 2000, max: 4 },
    capacitor:  { group: 'ship', name: 'Shield Capacitor', per: '+15% shield strength', base: 2200, max: 4 },
    vector:     { group: 'ship', name: 'Vector Thrusters', per: '+6% thrust and top speed', base: 1800, max: 4 },
    compressor: { group: 'ship', name: 'Cargo Compressor', per: '+25 ship hold space', base: 1500, max: 4 },
    tuning:     { group: 'pilot', name: 'Weapon Tuning', per: '+12% pilot weapon damage', base: 2400, max: 4 },
    chamber:    { group: 'pilot', name: 'Rapid Chamber', per: 'Pilot weapons fire 10% faster', base: 2400, max: 4 },
    phase:      { group: 'pilot', name: 'Phase Rounds', per: 'Every pilot shot pierces through creatures', base: 12000, max: 1, minTier: 3 },
    splitter:   { group: 'pilot', name: 'Barrel Splitter', per: 'Every pilot weapon fires one extra projectile', base: 16000, max: 1, minTier: 4 },
  };

  // ---------------- civilizations, trainers, caves ----------------
  const CIV_KINDS = ['greenman', 'reptoid', 'mantis', 'cyclops'];
  const CITY_WORDS = ['Spire', 'Citadel', 'Arcology', 'Haven', 'Prime', 'Concord', 'Bastion'];
  const CAVE_A = ['Howling', 'Black', 'Glittering', 'Deep', 'Whispering', 'Sunken', 'Burning', 'Hollow'];
  const CAVE_B = ['Caverns', 'Hollows', 'Depths', 'Grotto', 'Warrens', 'Maw', 'Pit', 'Lair'];
  // skills taught by city trainers (max level: town 2, city 3). Effects live in profile.js / surface.js.
  const SKILLS = {
    marksman: { name: 'Marksmanship', per: '+15% pilot weapon damage' },
    prospector: { name: 'Prospecting', per: '+25% harvesting speed' },
    survival: { name: 'Survivalist', per: '-25% hazard, lava and lightning damage' },
    medic: { name: 'Field Medic', per: 'Heal 1.5 HP per second on planets' },
    sprint: { name: 'Fleet-Footed', per: '+10% walking speed' },
    tough: { name: 'Toughness', per: '+25 pilot health' },
    gunnery: { name: 'Gunnery', per: 'Ship guns fire 8% faster' },
  };
  const SKILL_KEYS = Object.keys(SKILLS);
  // rare gear you can't buy: quest rewards from city elders, and loot from cave bosses
  const SPECIALS = {
    arcstaff:    { kind: 'weapon', from: 'city', name: 'Arc Caster',       desc: 'City-forged. Crackling arcs that pass through every creature in a line.' },
    cryorifle:   { kind: 'weapon', from: 'city', name: 'Cryo Rifle',       desc: 'City-forged. Fast, freezing bolts that hit hard.' },
    voidbow:     { kind: 'weapon', from: 'both', name: 'Void Bow',         desc: 'Silent void arrows that pierce everything. Huge damage.' },
    magmacannon: { kind: 'weapon', from: 'cave', name: 'Magma Cannon',     desc: 'Cave-born. Lobs molten slugs that explode in a wide blast.' },
    spinegun:    { kind: 'weapon', from: 'cave', name: 'Spine Launcher',   desc: 'Made from a cave beast. Fires a fan of bone spines.' },
    cityshield:  { kind: 'gear',   from: 'city', name: 'Personal Shield Belt', desc: '+80 pilot health on planets.' },
    jetboots:    { kind: 'gear',   from: 'city', name: 'Jet Boots',        desc: 'Walk 35% faster on planets.' },
    gravgloves:  { kind: 'gear',   from: 'city', name: 'Grav Gloves',      desc: '+8 pilot pack space.' },
    bonearmor:   { kind: 'gear',   from: 'cave', name: 'Bone Plate Armor', desc: '+60 pilot health. Carved from a cave boss.' },
    quantumdrill: { kind: 'tool',  from: 'both', name: 'Quantum Drill',    desc: 'Mines almost instantly and cuts anything a Thermal Lance can.' },
  };

  // ---------------- hostile threat level (1–5) ----------------
  // How dangerous a world's hostile wildlife is. Rises with distance from Haven and with your pilot level,
  // plus a per-planet roll (and a rare spike that makes a nearby world unexpectedly deadly).
  // Home space (< 6k) stays gentle until you're level 30. 0 = no hostile life.
  const THREAT_NAMES = ['Peaceful', 'Skittish', 'Aggressive', 'Dangerous', 'Lethal', 'Deadly'];
  function threat(planet, det, level) {
    if (!det.aliens.some((a) => a.hostile) && !det.guardian) return 0;
    const r = mulberry32(hash2(planet.x | 0, planet.y | 0, 4242));
    const roll = r(), spike = r() < 0.1, dk = Math.hypot(planet.x, planet.y) / 1000;
    let score = dk / 25 + ((level || 1) - 1) / 70 + roll * 1.4 + (spike ? 1.6 : 0);
    if (dk < 6) score = Math.min(score, (level || 1) >= 30 ? 1.99 : 0.99);
    return Math.max(1, Math.min(5, 1 + Math.floor(score)));
  }

  // ---------------- planet bosses ----------------
  // Some planets are held by a huge alien warship. You fight it in its own battlefield (not on the
  // shared map), and can't land or trade there until it's destroyed. Own dice: nothing else shifts.
  const BOSS_FACTIONS = {
    klaed:    { name: "Kla'ed",   color: '#ff5a4a', small: 'bullet', big: 'bigbullet', heavy: 'torpedo', wave: 'wave' },
    nairan:   { name: 'Nairan',   color: '#c46cff', small: 'bolt',   big: 'bolt',      heavy: 'rocket',  wave: null },
    nautolan: { name: 'Nautolan', color: '#5ee08a', small: 'bullet', big: 'spinningbullet', heavy: 'rocket', wave: 'wave', bomb: 'bomb' },
  };
  const BOSS_NAMES = ['Vorrak', 'Seraph of Ash', 'Kel-Tharos', 'The Leviathan', 'Undertow', 'Grief Engine', 'Mother Swarm', 'Blackwake', 'Iron Choir', 'Oblivion Gate', 'Hollow Crown', 'Thornheart'];
  function planetBoss(planet, seed, home) {
    const dist = Math.hypot(planet.x, planet.y);
    if (home || planet.station || dist < 3500) return null;
    const r = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 3131));
    if (r() > Math.min(0.2, 0.07 + dist / 250000)) return null;
    const tier = dist < 15000 ? 1 : dist < 40000 ? 2 : dist < 80000 ? 3 : 4;
    const facKeys = Object.keys(BOSS_FACTIONS), faction = facKeys[(r() * facKeys.length) | 0];
    const ship = tier >= 3 || r() < 0.3 ? 'dreadnought' : 'battlecruiser';
    const name = BOSS_NAMES[(r() * BOSS_NAMES.length) | 0];
    const hp = Math.round((ship === 'dreadnought' ? 220 : 130) * (1 + (tier - 1) * 0.55));
    return {
      faction, ship, tier, name, hp,
      title: `${BOSS_FACTIONS[faction].name} ${ship === 'dreadnought' ? 'Dreadnought' : 'Battlecruiser'} "${name}"`,
      escorts: 1 + tier + (ship === 'dreadnought' ? 1 : 0),
      reward: Math.round((ship === 'dreadnought' ? 2600 : 1500) * tier * (0.9 + r() * 0.3)),
      gearChance: 0.25 + tier * 0.12,
    };
  }

  // ---------------- generator ----------------
  const cache = new Map();
  function details(planet, seed) {
    const key = planet.id;
    if (cache.has(key)) return cache.get(key);
    if (planet.station) { const d = stationDetails(planet, seed); cache.set(key, d); return d; }
    const r = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 4242));
    const t = planet.type, home = planet.id === '0:0';

    // conditions
    const hazards = [];
    let temp = Math.round(-20 + r() * 60), air = 'Breathable', grav = +(0.7 + r() * 0.6).toFixed(2);
    if (!home) {
      if (t === 0) { hazards.push('gravity'); grav = +(2.4 + r()).toFixed(2); if (r() < 0.4) { hazards.push('vacuum'); air = 'Thin'; } else air = 'Stormy'; }
      if (t === 1) { hazards.push('heat'); temp = Math.round(180 + r() * 300); air = 'Scorching'; if (r() < 0.5) { hazards.push('gravity'); grav = +(2.2 + r()).toFixed(2); } }
      if (t === 2) { if (r() < 0.4) { hazards.push('cold'); temp = Math.round(-90 - r() * 80); } air = 'Humid'; }
      if (t === 3) { hazards.push('toxic'); air = 'Toxic'; if (r() < 0.3) { hazards.push('heat'); temp = Math.round(120 + r() * 200); } }
      if (t === 4) { hazards.push('vacuum'); air = 'None'; grav = +(0.15 + r() * 0.3).toFixed(2); if (r() < 0.3) { hazards.push('cold'); temp = Math.round(-150 - r() * 70); } }
      if (t === 5) { if (r() < 0.2) { hazards.push('vacuum'); air = 'Thin'; } }
    }
    // newer world types: their own dice, so older planets keep their conditions
    if (!home && t >= 6) {
      const q = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 6262));
      hazards.length = 0;
      if (t === 6) { hazards.push('magma'); temp = Math.round(380 + q() * 400); air = 'Sulfurous'; if (q() < 0.3) { hazards.push('gravity'); grav = +(2.2 + q()).toFixed(2); } }
      if (t === 7) { hazards.push('deepcold'); temp = Math.round(-110 - q() * 90); air = 'Frozen'; }
      if (t === 8) { temp = Math.round(30 + q() * 18); air = 'Humid'; }
      if (t === 9) { hazards.push('resonance'); if (q() < 0.5) { hazards.push('vacuum'); air = 'None'; } else air = 'Thin'; temp = Math.round(-60 + q() * 40); }
      if (t === 10) { hazards.push('static'); air = 'Stormy'; if (q() < 0.4) { hazards.push('gravity'); grav = +(2.1 + q()).toFixed(2); } }
      if (t === 11) { hazards.push('radiation'); air = 'Irradiated'; }
      if (t === 12) { hazards.push('spores'); air = 'Spore-thick'; if (q() < 0.4) { hazards.push('toxic'); air = 'Toxic spores'; } }
      if (t === 13) { if (q() < 0.5) { hazards.push('vacuum'); air = 'Thin'; } else air = 'Dusty'; }
      if (t === 14) { hazards.push('acid'); air = 'Acidic mist'; temp = Math.round(32 + q() * 8); }
      if (t === 15) { hazards.push('vacuum', 'void'); air = 'None'; grav = +(0.1 + q() * 0.2).toFixed(2); }
      if (t === 16) { hazards.push('vacuum'); air = 'None'; temp = -40; grav = 1; }
    }
    const gearNeeded = [...new Set(hazards.map((h) => HAZARDS[h].gear))];

    // services
    const portChance = [0.35, 0.3, 0.6, 0.25, 0.35, 0.8, 0.25, 0.35, 0.45, 0.3, 0.2, 0.15, 0.35, 0.2, 0.15, 0.15, 0.4][t];
    const spaceport = home || r() < portChance;
    const shops = [];
    if (spaceport) {
      shops.push('market');
      for (const s of ['shipyard', 'outfitter', 'armory', 'tools']) if (home || r() < 0.5) shops.push(s);
      if (shops.length === 1) shops.push(['shipyard', 'outfitter', 'armory', 'tools'][(r() * 4) | 0]);
    }
    const priceMod = home ? 1 : 0.85 + r() * 0.35;

    // resources found here (2-3 of the type's natives, sometimes a relic)
    const natives = NATIVE[t].slice();
    const resources = natives.filter((_, i) => i < 2 || r() < 0.6);
    if (r() < 0.15) resources.push('relic');
    // void crystals: rare fuel source on far-flung worlds (separate dice so other planet traits don't change)
    if (Math.hypot(planet.x, planet.y) > 20000 && mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 999))() < 0.25) resources.push('voidcrystal');
    // extra raw materials + economy: their own dice, so nothing else about older planets changes
    const rx = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 5161)), dist0 = Math.hypot(planet.x, planet.y);
    if (!home) {
      const ex = EXTRA[t].filter((k) => RESOURCES[k].tier < 3);
      const n = 1 + (rx() < 0.55 ? 1 : 0);
      for (let i = 0; i < n && ex.length; i++) { const k = ex.splice((rx() * ex.length) | 0, 1)[0]; if (!resources.includes(k)) resources.push(k); }
      // rare materials: the farther out, the likelier (≈25% at 15k, 60% at 40k, 85%+ past 60k)
      const rare = EXTRA[t].filter((k) => RESOURCES[k].tier === 3);
      if (rare.length && dist0 > 12000 && rx() < Math.min(0.9, (dist0 - 8000) / 55000)) resources.push(rare[(rx() * rare.length) | 0]);
      if (dist0 > 60000 && rx() < 0.3) resources.push(rx() < 0.5 ? 'darkmatter' : 'aetherbloom');
      if (t === 15 && !resources.includes('darkmatter') && rx() < 0.5) resources.push('darkmatter'); // shattered worlds expose the deep stuff
      if (t === 14 && !resources.includes('aetherbloom') && rx() < 0.35) resources.push('aetherbloom');
    }

    // market prices: natives are cheap & buyable here, everything else sells high
    const prices = {};
    for (const k of ORIG_RES) {
      const native = resources.includes(k);
      prices[k] = {
        sell: Math.max(1, Math.round(RESOURCES[k].base * (native ? 0.55 + r() * 0.25 : 1.05 + r() * 0.45))),
        buy: native && k !== 'relic' ? Math.round(RESOURCES[k].base * (0.85 + r() * 0.2)) : null,
      };
    }

    // economy (spaceports only) and prices for the newer materials and trade goods
    const economy = spaceport ? (home ? 'hub' : ECON_BY_TYPE[t][(rx() * ECON_BY_TYPE[t].length) | 0]) : null;
    for (const k of Object.keys(RESOURCES)) {
      if (ORIG_RES.includes(k)) continue;
      const R = RESOURCES[k], native = resources.includes(k);
      if (R.good) {
        const made = economy && ECONOMIES[economy].produces.includes(k);
        prices[k] = { sell: Math.round(R.base * (made ? 0.5 + rx() * 0.15 : 0.9 + rx() * 0.3)), buy: made ? Math.round(R.base * (0.7 + rx() * 0.15)) : null };
      } else prices[k] = { sell: Math.max(1, Math.round(R.base * (native ? 0.55 + rx() * 0.25 : 1.05 + rx() * 0.45))), buy: native ? Math.round(R.base * (0.85 + rx() * 0.2)) : null };
    }
    if (economy) for (const k of ECONOMIES[economy].wants) if (!resources.includes(k)) prices[k].sell = Math.round(RESOURCES[k].base * (1.5 + rx() * 0.45));
    for (const k in prices) if (prices[k].buy != null && prices[k].sell >= prices[k].buy) prices[k].sell = Math.max(1, Math.floor(prices[k].buy * 0.85)); // never buy-and-resell for profit in one place

    // lifeforms
    const roll = r();
    const aliens = [];
    if (home) aliens.push(alienSpecies(r, false, t));
    else if (roll < 0.25) aliens.push(alienSpecies(r, false, t));
    else if (roll < 0.5) aliens.push(alienSpecies(r, true, t));
    else if (roll < 0.6) { aliens.push(alienSpecies(r, false, t)); aliens.push(alienSpecies(r, true, t)); }

    // ancient ruins — more common and richer the farther you are from Haven
    const dist = Math.hypot(planet.x, planet.y);
    const tier = dist < 15000 ? 1 : dist < 40000 ? 2 : dist < 80000 ? 3 : 4;
    const uniq = getUniqueSites(seed)[planet.id];
    let ruins = null;
    if (uniq) ruins = { tier: 4, unique: uniq };
    else if (!home && r() < Math.min(0.55, 0.1 + dist / 120000)) ruins = { tier };
    if (!ruins && t === 13) ruins = { tier: Math.max(2, tier) }; // ruin worlds always have a dig site
    const guardian = ruins && (ruins.tier >= 3 || t === 13)
      ? { name: 'Ancient Sentinel', hostile: true, hue: 275, eyes: 1, size: 22, hp: 8, speed: 130, ranged: true, sentinel: true } : null;

    const boss = planetBoss(planet, seed, home);

    // civilizations & caves: their own dice, so nothing else about a planet changes
    const cq = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 7171));
    let civ = null, cave = null;
    const friendly = aliens.find((a) => !a.hostile);
    if (!home && friendly && t !== 16) {
      const roll = cq();
      const tier = dist > 5000 && roll < 0.14 ? 'city' : roll < 0.36 ? 'town' : null;
      if (tier) {
        const kind = CIV_KINDS[(cq() * CIV_KINDS.length) | 0];
        const people = alienSpecies(cq, false, t, { kind });
        const sk = SKILL_KEYS.slice(), skills = [];
        for (let i = 0; i < 2; i++) skills.push(sk.splice((cq() * sk.length) | 0, 1)[0]);
        civ = { tier, people, name: people.name.replace(/(ans|i)$/, '') + ' ' + (tier === 'city' ? CITY_WORDS[(cq() * CITY_WORDS.length) | 0] : 'Town'), skills, hue: (cq() * 360) | 0 };
      }
    }
    if (!home && t !== 16 && !civ && cq() < 0.16) {
      cave = { diff: Math.max(1, Math.min(5, 1 + Math.floor(dist / 18000 + cq() * 0.9))), seed: (cq() * 1e9) | 0,
        name: CAVE_A[(cq() * CAVE_A.length) | 0] + ' ' + CAVE_B[(cq() * CAVE_B.length) | 0] };
    }
    const d = {
      ruins, guardian, distFromHome: dist, boss, civ, cave,
      temp, air, grav, hazards, gearNeeded, spaceport, shops, priceMod, resources, prices, aliens, economy,
      surfaceSeed: hash2(planet.x | 0, planet.y | 0, seed + 777),
    };
    cache.set(key, d);
    return d;
  }

  // painted planet art (SBS Tiny Planet Pack, CC0): a few looks per planet type
  const ART = [
    ['Saturn', 'Jupiter'],            // ringed giant
    ['Hot', 'Venus'],                 // hot gas giant
    ['Neptune', 'Uranus', 'Icy'],     // ocean
    ['Radiated', 'Crystal'],          // toxic
    ['Moon', 'Mercury', 'Mars'],      // barren
    ['Earth', 'Terrestrial'],         // terran
    ['Lava', 'Magma'], ['Glacier', 'Frost'], ['Jungle', 'Canopy'], ['Prism'], ['Tempest', 'Cyclone'], ['Irradiated'],
    ['Mycelia'], ['Ruinworld'], ['Livingworld'], ['Shattered'], ['Station'], ['SpaceStation'],
  ];
  const ART_NAMES = [...new Set(ART.flat())];
  function art(planet) {
    if (planet.id === '0:0') return 'Earth';
    const list = ART[planet.type];
    return list[hash2(planet.x | 0, planet.y | 0, 4711) % list.length];
  }

  // ---------------- wormholes ----------------
  // Rare: ~3% of planets beyond 5k from Haven hide one on their surface. Separate dice, so nothing else changes.
  function hasWormhole(planet, seed) {
    if (planet.id === '0:0' || Math.hypot(planet.x, planet.y) < 5000) return false;
    return mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 5150))() < 0.03;
  }
  // Where an uncharted wormhole leads: a planet 70k-220k away in a random direction
  function wormholeTarget(planet, seed, universe) {
    const r = mulberry32(hash2(planet.x | 0, planet.y | 0, seed + 5151));
    const a = r() * Math.PI * 2, d = 70000 + r() * 150000;
    const x = planet.x + Math.cos(a) * d, y = planet.y + Math.sin(a) * d;
    for (let rad = 9000; rad <= 72000; rad *= 2) {
      const ps = universe.planetsNear(x, y, rad).filter((p) => p.id !== '0:0' && p.id !== planet.id);
      if (ps.length) { ps.sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y)); return ps[0]; }
    }
    return null;
  }

  return { MODS, SKILLS, SPECIALS, CIV_KINDS, hasWormhole, wormholeTarget, RESOURCES, HAZARDS, ITEMS, SHOPS, FOUND, UNIQUES, details, rollLoot, getUniqueSites, uniqueSiteList, stockFor, ECONOMIES, threat, THREAT_NAMES, makeSpecies: alienSpecies, ALIEN_KINDS, BOSS_FACTIONS, art, ART_NAMES };
});
