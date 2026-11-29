# Space Pilot — prototype

Double-click `index.html` to play (Chrome or Brave). No install needed.

## Main menu & saves
- **Title screen**: Continue · New Game · Online · Settings. **Esc** in game opens the pause menu (Resume, Settings, Save & quit).
- **5 save slots** (`spacepilot-slot-1..5` in browser storage). Continue shows your latest pilot plus every slot (load / delete).
  Your position is saved, so you pick up where you left off. Autosave interval is in Settings.
- **New Game**: pilot name, ship (Vanguard, Ranger, Scarab, Falcon, Bulwark, Wraith — `SHIP_MODELS` in `js/profile.js`),
  background (Drifter, Trader, Bounty Hunter, Explorer, Outlaw — starting perks), difficulty (damage taken + starting credits),
  galaxy seed (same number = same galaxy) and save slot.
- **Online**: host / join screens are ready, but there's no game server yet. Put the server's address in Settings → Online once it exists.
- **Settings** (`js/settings.js`): options marked "coming soon" are saved but don't do anything yet.

## Music
- "Drifting Through the Nebula" loops in the background (`assets/music`, ogg with mp3 fallback), starting on your first click/key press.
- Volume: Settings → Audio (Master × Music). Mutes when the window loses focus (toggle in the same tab).

## Controls
- W / S — throttle / brake
- A / D — turn (arrow keys work too)
- SPACE — fire
- M (or Tab) — sector map
- B (or the 🏠 button by the mini-map) — show the way home to Haven, mouse wheel zooms it
- Q — lock on to the nearest ship / release lock
  - while locked: A/D circle around it, W/S move closer/farther, SPACE fires (auto-aimed)
- R — scan the nearest planet in scanner range
- P — planet database: search by name, type, resource, lifeform, 'ruins', 'spaceport', 'visited'…;
  press ➤ on a planet to mark it for travel (dashed line + arrow on the mini-map, pointer around your ship)
- E — land when close to a planet
- T — hail the ship you're locked onto (buy from smugglers; some ships offer jobs — press T again to accept)
- L (or the 📋 button under 🏠) — Mission Log: view, accept, save, delete and abandon missions
- R while locked onto a ship — scan that ship (exposes smugglers)

Your hull, alignment (good vs evil) and active missions show on screen.
- H — hide the controls panel
- C — Cargo panel (space and on foot): see your ship hold and pilot pack, drop/jettison items, load your pack into the ship

## What's in this build
- Ship flight with momentum + gentle drag (you coast, then slowly settle)
- Endless procedurally generated universe: the map is split into 3000×3000 "chunks";
  each chunk is generated from a seed, so the same spot always has the same planet
- Round radar (top right) showing planets and ships by faction, plus a big sector map
- Ambient traffic: traders, military, pirates, rebels (not hostile yet — you can shoot them)
- Starting planet "Haven" right next to spawn

## Scanning & the planet database
Planets start out unknown. Press R near one to scan it (range = dashed ring on the radar).
- Scanner Mk1 (start): name, type, conditions, hazards, common resources
- Scanner Mk2: + all resources (rare ones too), settlements/shops
- Scanner Mk3: + number of life signatures, ancient ruin signals
Lifeforms are only identified when your astronaut SEES them on the surface. Whether they're
friendly or hostile is learned from behavior: hostiles reveal themselves by attacking,
friendlies when you talk to them. Resources you spot on foot are logged too.
Upgrade the Planet Scanner at a Shipyard; each Mk also scans farther and faster.

## Ancient ruins & artifacts
Some planets hide ancient ruins (hold E to excavate). They get more common and richer the
farther you fly from Haven (tier 1 <15k, tier 2 <40k, tier 3 <80k, tier 4 beyond).
- Artifacts: sell at any spaceport (Hold & Gear tab). Worth ~350 cr near home up to ~6,500+ far out.
- Found-only gear: Precursor Lance, Void Repeater, Nova Launcher, Phase-Weave Vest,
  Precursor Exosuit (all hazards), Ancient Engine Core, Seer Lens, Living Hull Crystal.
- Tier 3+ ruins are guarded by Ancient Sentinels.
- 8 one-of-a-kind legendary finds, each on exactly ONE planet, from ~30k to ~140k out
  (The Starheart, Ember of Vael, Hollow Sun Compass, Crown of the First Pilots,
  Wanderer's Shroud, Leviathan Drive, The Silent Choir, The Worldseed).
  A Mk3 scan shows a gold "extremely strong signal" on those planets.
You must carry what you dig up back to your ship — die and it stays in the ruins.

## Ship weapons & defenses (Shipyard)
Guns (Space, switch with 1): Twin Blasters (start), Pulse Laser (fast), Heavy Cannon (4x damage),
Flak Scatter (5-shot spread), Railgun (pierces every ship in a line).
Secondary (F, switch with 2, uses ammo bought at Shipyards): Missile Rack (homing, follows your
lock), Torpedo Bay (huge blast), Mine Layer (proximity mines behind you), EMP Pulse (disables
nearby ships for 3.5s).
Defenses: Shield Generator (3 levels, recharges after 3s without hits), Point Defense Turret
(shoots down 25%/45% of incoming fire), Afterburner (Shift: 2.5s speed burst), Hull Plating.
Stats live in `SHIP_WEAPONS` in `js/profile.js`; prices in `ITEMS` in `js/planets.js`.

## Warp drive
Buy a Warp Drive at a Shipyard (Mk1 range 50k, Mk2 120k). Mark a planet for travel (P → ➤, or N
for mission markers), then press J: the drive charges for 3s (enemy hits cancel it) and jumps you there.
Each jump burns 1 warp cell. Cells are hard to get:
- merchant guild fuel depots (~1,100 cr) and pirate black markets (~950 cr) only
- ~10% of ship wrecks
- refine 2 Void Crystals into 1 cell at your home base (Void Crystals: rare, mined on worlds 20k+ out)
Tank holds 3 cells (+3 per Warp Cell Tank upgrade).

## Wormholes
Rare: about 1 in 30 planets beyond 5k from Haven hides a wormhole somewhere on its surface
(a Mk3 scan detects the anomaly; otherwise you find it exploring on foot). Hold E in it and you
and your ship are pulled 70k-220k across the galaxy — nobody knows where until someone goes through.
Once traveled, the link is charted: a return wormhole appears on the far side, both planets show
🌀 in space and in the database (search "wormhole"), and the sector map draws a dotted purple line
between them. No fuel needed — but you might land deep in hostile space, far from your home save.

## Home base (Haven) & dying
Landing at Haven opens your Home Base: storage, hangar loadout, refinery, trophy room.
Docking at home SAVES your ship: upgrades, weapons, gear, cargo, artifacts, ammo, fuel.
If your ship is destroyed anywhere, you respawn at Haven with exactly that saved ship —
everything picked up since (cargo, artifacts, new gear, even a one-of-a-kind find) is lost.
One-of-a-kind items lost this way go back to their ruins. Credits are banked and always kept.
Items put in base storage can never be lost. The HUD shows "At risk if destroyed" while
you're carrying unsaved value.

## Mission waypoints
Every mission with a destination shows on the mini-map and sector map (red ◆ invasions,
gold ◆ warlords/bounties/raids). Bounties point to the nearest pirate clan, raids to the nearest
guild trade lanes. Press N to mark the next mission for travel, or use ➤ in the Missions tab.

## Alignment: good vs evil
Every pilot has an alignment from -100 (evil) to +100 (good), shown as a meter on the HUD.
Titles: Dread Reaver (≤ -60), Outlaw, Drifter (neutral), Defender, Paragon (≥ 60).
- Destroying ships: trader -8, military -10, rebel -3, bounty hunter -6, pirate +3, reaver +5
  (half penalty if they shot at you first)
- Killing peaceful aliens -6; first peaceful contact with a species +1
- Missions: bounties and defending natives push you good; raids and joining invasions push you evil
Who attacks you depends on it — but space is kept calm on purpose:
- Only some pirates are raiders (about 1 in 5 for neutral pilots, about half for good pilots);
  evil pilots are left alone. Military attacks pilots at -40 or worse; some rebels attack Paragons.
- At most 2 ships will jump you unprovoked at a time, and only if they get close (~1.6k).
- After a fight ends you get 60-105 seconds of quiet ("Quiet lanes" under the radar).
- After a long quiet stretch, one raider in the area may come looking for you.
- Space right around spaceport planets is patrolled ("🛡 Patrolled space"): no unprovoked attacks.
- At ±60 an occasional hunter comes for you (only one at a time): Bounty Hunters if you're evil,
  Reavers if you're good.
- Anyone you shoot fights back, along with nearby ships of the same faction; police defend traders.
All of these numbers are in `CALM` in `js/game.js`.

## Fleet battles
Every 4-6 minutes two fleets (5-8 ships each) clash 3-4k away: military vs pirates, a trade convoy
vs pirates, military vs rebels, or rebels vs pirates. They show as an orange ⚔ on the radar.
Stay clear, or join in: shoot one side and that side turns on you while the other fights alongside you.
If the side you helped wins, they pay you (250 + 150 per enemy ship you destroyed).
Alignment still applies to every kill (helping pirates against traders is evil).
Repair your hull at any spaceport (free at Haven). See "Home base & dying" for what happens if you're destroyed.

## Cargo: ship hold vs pilot pack
- **Ship hold**: 60 base, +40 per Cargo Bay Expansion (Shipyard, 5 levels → 260). Market sales use the hold.
- **Pilot pack**: what your astronaut carries on foot. 8 base, +6 per Bigger Pack (Outfitter, 3 levels → 26).
  Everything you gather on a planet goes into the pack. Walk back to the ship and press C to load it into the hold
  (it also unloads automatically when you board). Black out on the surface and the pack is lost.
- Dropping: on foot it becomes a crate on the ground (pick it up quickly with E, no tools needed);
  in space it's jettisoned as a canister you can fly over to scoop back up (salvagers may grab it).

## Planet boss battles
- ~1 in 6 planets (more often far from Haven) is held by an alien warship: a Kla'ed, Nairan or Nautolan Battlecruiser or Dreadnought.
  Guarded planets show a pulsing ring and "☠ GUARDED" once scanned or when you're close; the Planet Database lists the boss and reward.
- You can't land, trade or take missions there until it's destroyed. Press E in orbit, then E again to engage.
- The fight happens in a **separate battlefield** (not on the shared map — the world you left is packed away and restored),
  so in multiplayer a boss fight never disturbs anyone else.
- Boss attacks: bullet spreads, rings, homing rockets/torpedoes (shoot them down), waves, Nautolan bombs that burst,
  and a telegraphed sweeping death ray. At ~55% it raises a shield and launches frigate escorts; at 25% it gets angry.
- Leave the red ring for 2.5 s to retreat (the boss repairs). Die and you're rebuilt at Haven like normal.
- Win: credits, a Warship Core artifact, a chance at rare gear, +5 good — then land on the freed planet.
- Tuning: `planetBoss` in `js/planets.js` (how often, HP, rewards), `bossAttack` / `updateArena` in `js/game.js` (patterns, timing).

## Missions
Up to 5 active at once. Manage them all in the **Mission Log (L)**:
- **Active** — details, mark course, abandon
- **Saved offers** — jobs you saved from planets, vendors and hailed ships (expire after 30 min); accept or delete
- **📡 Comm network** — open contracts for your region you can accept from anywhere (refresh every 5 min)

Where missions come from:
- Comm network (Mission Log), spaceport Missions boards
- Shop vendors — each shop may have one job (market: fetch resources or smuggling in pirate/rebel space; armory: bounties/raids; tool shop: surveys; shipyard/outfitter: courier runs)
- Friendly natives on wild (no spaceport) worlds ask for resources once you've met them
- Hailed ships (lock Q, hail T): traders → courier, military → pirate bounty, pirates → raid, rebels → strike on patrols, smugglers → smuggling run, salvagers → survey

Types:
- Bounty (good): destroy N pirate ships — pirates show up more often while it's active
- Raid / Strike (evil): destroy N trader / military ships
- Courier (good) / Smuggling (evil): land at the destination planet to deliver
- Survey (good): scan (R) or land on an uncharted planet
- Fetch (good): bring N of a resource back to whoever asked
- Invasion: a friendly race is being invaded. Fly there, land, and pick a side —
  defend the natives (good) or join the invaders (evil, pays more). Natives and invaders fight
  each other; your side fights with you and your shots pass through your allies.
Distress calls also arrive over time and add an invasion mission on their own.

## Territories (multi-planet powers)
Space is divided into territories, each controlling several planets and the space around them
(dashed circles on the radar and sector map; your current territory shows under the radar):
- Accords (blue): lawful military governments; heavy patrols, few pirates; contraband is illegal.
  Haven sits inside the Haven Accord.
- Pirate clans (red): pirate space with smugglers and black markets (contraband sells for 50% more).
  Each clan has a warlord.
- Merchant guilds (gold): busy trade lanes, salvagers, a few smugglers.
- Rebel worlds (orange): distrust anyone very good or very evil.
- Alien dominions (purple and other colours): an alien species rules the space; their ships fly there.
Each territory has a standing with you: Friendly, Wary or Hostile. It starts from your alignment and changes
with what you do there (destroying their ships hurts it, destroying their enemies helps). In hostile
territory their ships hunt you, fights come quicker and spaceports don't protect you.

## Warlords
Every pirate clan is ruled by a named warlord whose flagship (3-way spread guns, 70 hull,
4 escorts) patrols near the clan's capital. Accord and guild spaceports post warlord bounties.
The flagship wreck holds big credits, a war trophy artifact and often a piece of ancient gear.
A new warlord takes over 30 minutes after one falls.

## Salvagers & wrecks
Destroyed ships often leave a wreck. Fly over it to grab credits, cargo, sometimes tech.
Salvagers (grey ships) race to wrecks too, especially after fleet battles.

## Smugglers
Smugglers look exactly like traders. Lock on (Q) and scan the ship (R) to expose one.
Then either destroy it (+200 cr bounty, Good) or hail it (T) to buy 3 contraband for 285 cr (Evil).
Destroying a smuggler you didn't scan counts as killing an innocent trader.

## Player ratings (multiplayer, later)
The save already has a `playerRep` slot. Plan: after any interaction with another human pilot
(trade, fight, rescue, mission together) both get a thumbs up/down prompt. The server keeps one
rating per pair per day to stop abuse, and shows it as a pilot rating next to alignment.

## Alien body types (surface)
Each species gets a body type based on its planet type (separate dice, so existing planets don't change):
- **Mushroom folk** — 5 bodies (dotcap, gillcap, flat, pointy, skullshroom) × 15–22 colorways; 4-direction walk; hostile ones squash or puff spores
- **Living stump** (melee, root spikes) · **Rock golem** (slow, very tough, hits hard) · **Hive drone** (spits stingers)
- **Carnivorous bloom** (rooted, shoots seeds) · **Ambush sprout** (hostile only: hides as a lump, erupts when you walk close)
- **Slimes** (green, poison, lava — lava slimes burn harder; 4-direction) · **Predator plants** (3 walking snapper plants; 4-direction)
- **Blob creatures** — the original code-drawn aliens
**Code-drawn aliens** (`js/codealien.js`, no image files): drift jelly (floats, stinging tentacles), shellback (armored crab, claws), veilmoth (flyer, shoots stinging dust), burrow maw (hides in a hole, erupts to bite; hostile only), shard wisp (orbiting crystals it flings). Humanoids: little green man (big head and eyes, ray gun; some are greys), lizardfolk (tail, spear or claws), cyclops brute (slow, tough, club slam), mantid (fast insect-person with scythe arms). Each species gets its own seed (`look.seed`) that sets its colors, size, legs, eyes, tentacles and markings, so no two species look alike. Draw size: `SCALE` in `js/codealien.js`.

Planet type → body types: `KIND_BY_TYPE` in `js/planets.js`. Sizes/animation speed: `SCALE` / `FPS` in `js/alienlook.js`.
Art is packed by `tools/build_aliens.py` into `assets/aliens/` + `js/alienart.js`.

## Planets
Every planet can be landed on. Each one is generated from the seed with:
- Conditions (temperature, atmosphere, gravity) and hazards: no air, toxic, extreme heat/cold,
  crushing gravity. Each hazard needs a piece of gear (Vacuum Suit, Hazmat Suit, Thermal Suit,
  Grav Boots). You can explore without it, but you lose health every second.
- Shops (only on planets with a spaceport): Market, Shipyard (ship upgrades), Outfitter (pilot gear),
  Armory (pilot weapons), Tool Shop (drills, scanner).
- Resources to harvest. Ore/crystals need a Mining Drill; plants, ice, gas and spores are gathered by hand.
  Each planet's market sells its local resources cheap and pays more for everything else, so haul
  goods between planets for profit.
- Lifeforms: friendly aliens (talk with E — they may give you a gift) and hostile ones that chase
  you, some spit acid. Hostiles drop Alien Hide. Shooting a friendly makes it angry.
- Ancient ruins on some planets (see above).

On the surface: WASD walk, mouse aim, click or SPACE shoot, hold E to harvest, E to talk / board ship.
If your health hits zero you're rescued back to the ship, but lose that trip's haul plus a 100 cr fee.

Progress (credits, cargo, gear, upgrades) saves automatically in the browser.
To wipe it: open the browser console (F12) and run `Profile.reset()`.

## Files
- `js/world.js` — universe generator (planets, names). Shared code.
- `js/sim.js`   — ship physics + bullets. Shared code.
- `js/planets.js` — planet details (hazards, shops, resources, aliens) + shop catalog. Shared code.
- `js/profile.js` — your credits, cargo, gear, upgrades, saving
- `js/domains.js` — territories: who controls which space, standing, warlords
- `js/missions.js` — all mission types and sources (boards, comm network, vendors, natives, hailed ships), leads, completion
- `js/landing.js` — the landing screen (overview, market, shops, missions)
- `js/database.js` — the planet database screen
- `js/missionlog.js` — the Mission Log screen (L)
- `js/cargo.js` — the Cargo panel (C)
- `js/menu.js` — title screen, new game, continue, online, settings, pause menu
- `js/settings.js` — settings list and storage
- `js/alienlook.js` — draws sprite aliens; `js/alienart.js` — their generated sprite atlas
- `js/surface.js` — walking around on a planet
- `js/game.js`  — browser-only: keyboard, camera, drawing, radar, NPC traffic, HUD, switching modes
- `assets/ships` — "Spaceship Pack" art (player, planets, shots, explosion, flames)
- `assets/npc`   — "Tiny Ships" pack art (NPC ships)
- `assets/planets` — painted planets (SBS Tiny Planet Pack, CC0); which planet types use which art: `ART` in `js/planets.js`
- `assets/bg` — space backdrops per territory (SBS Seamless Space Backgrounds, CC0)
- `assets/pilot.png` — "Outer Buddies" pilot (on-foot character)

## Tuning (easy tweaks)
- Ship feel: `DEFAULT_STATS` at the top of `js/sim.js` (thrust, brake, maxSpeed, turnRate, drag)
- Factions (speed, health, fire rate, alignment change per kill): `FACTIONS` in `js/game.js`
- Who attacks you at which alignment: `hostileToPlayer` in `js/game.js`
- Mission rewards: `js/missions.js`
- Planet density/size: `genChunk` in `js/world.js` (`r() < 0.5` = 50% of chunks get a planet)
- Prices, gear and upgrades: `ITEMS` in `js/planets.js`
- Found gear, legendary items and where they are: `FOUND` / `UNIQUES` in `js/planets.js`
- Starting credits: `fresh()` in `js/profile.js`
- Different universe: change `seed` in `CFG` in `js/game.js`

## Multiplayer plan (later, hosted on Render)
The code is already split so this is a straightforward step:
1. `world.js` and `sim.js` load in Node unchanged (`require('./js/sim.js')`).
2. A small Node server (Express + `ws` WebSockets) runs `Sim.stepShip` at 60 ticks/sec
   for every connected player and the NPCs.
3. Each browser sends only its input object `{left, right, thrust, brake, fire}`;
   the server sends back ship positions ~20 times/sec.
4. Every client generates planets locally from the shared seed, so the universe itself
   never has to be sent over the network.
Render's free web service tier can host this for testing.

## Asset licenses
- Boss warships (Foozle Void Fleet Packs 1–3): CC0, free for commercial use
- Slime mobs + predator plant mobs: CraftPix free license (https://craftpix.net/file-licenses/) — commercial use OK, don't redistribute the raw files
- Mushroom aliens, Monsters of nature: no license file included — check the source before selling
- Screaming Brain Studios planet + background packs: CC0 public domain (no credit required).
- Spaceship Pack / Outer Buddies: free + commercial use allowed.
- Tiny Ships (Disruptor Art): use freely, just don't resell the pack itself.

## Landing animation & boss music
Pressing E near a planet starts a short descent (`beginDescent` / `updateDescent` in `js/game.js`): the ship loops once around the planet while spiralling in, shrinks as it drops (its shadow closes in under it), then the landing screen opens. You can't be hurt or steer during it. Winning a boss fight lands you the same way.
Music (`js/music.js`) has two tracks: Drifting Through the Nebula while exploring, Event Horizon during planet boss battles (Mothership_Assault is still in assets/music if you want it back). `Music.setTrack('main' | 'boss')` crossfades between them.

## Pilot levels & XP (`js/pilot.js`)
XP raises your pilot level from 1 to 200 (K opens the Pilot Record). XP is never lost when you die.
Level L → L+1 costs `100 + 12·L^1.7` XP (curve v2). ~3k XP reaches level 10, ~180k level 50, ~1.1M level 100, ~7.2M level 200 (about an hour a day for a year at ~20k XP/hour). Saves from the old curve are re-leveled from their total XP.



**XP sources** (×1 near Haven, rising to ×3 at 100k out): mission (50 + 4% of its pay) · ship kill (8 + 2×its hull) · ace 300 · warlord flagship 250 · planet boss 400 + 200×tier · fleet battle win 80 · first scan of a planet 25 (deeper scans 10/level) · first landing 20 · new species 15 · hostile surface alien 6 + 2×its hp · ruins discovered 120 · ruins excavated 200 (one-of-a-kind relic 1000) · wormhole charted 100 · wreck 5 · derelict 60.

**Every level:** +0.5% mission pay, +0.25% max hull, −0.2% scan time, +0.1% ship speed.

**Unlocks:** 5 / 20 / 40 / 125 one more mission slot each · 8 +15 cargo · 12 Scrapper (more wrecks, +25% wreck credits) · 15 event: Derelict Signals · 25 Ancient Sense (hidden: any scan shows ruins) · 30 +2 warp cells · 35 event: Ace Bounties · 50 Relic Whispers (hidden: sector map hints at the nearest unclaimed relic) · 65 +20% shields · 75 guns fire 10% faster · 100 Golden Wake (gold engine trail) · 150 Fortune Hunter (hidden) · 175 Lucky Star (hidden: 10% double XP) · 200 Star-Walker (halo).
Ranks: Cadet, Ensign (5), Pilot (10), Lieutenant (20), Commander (35), Captain (50), Ace (75), Commodore (100), Admiral (130), Legend (160), Star-Walker (200).

## Combat maneuvers
Double-tap **A / D** (or ←/→): sideways slide (~150 units, afterimages, 0.9 s cooldown).
Double-tap **S** (or ↓): backflip. The ship flips over and ends facing the other way with its momentum reversed; you can't be hurt or fire during the 0.6 s flip (2.5 s cooldown).
Both add motion on top of normal flight, so they work even at top speed. Tuning: `MAN` in `js/game.js`. The flight panel shows SLIDE / FLIP lit when ready.

## Mined-out deposits stay mined
Each planet remembers what you've harvested (`Profile.data.mined`, in `js/surface.js`), so leaving and landing again doesn't refill it. Ordinary deposits grow back 30 minutes of play time after your last dig there (`REGROW`); relics never come back.

## Hostile threat levels (1–5)
Every world with hostile life has a threat level (`Planets.threat` in `js/planets.js`). It rises with distance from Haven (about +1 per 25k) and with your pilot level (+1 per ~70 levels), plus a per-planet roll and a rare spike that makes a nearby world unexpectedly deadly. Home space (< 6k) stays at 1 until level 30.
Scaling per level (`THREAT` in `js/surface.js`):

| Lv | Name | Health | Damage | Notices you at | Gives up at | Behavior |
|---|---|---|---|---|---|---|
| 1 | Skittish | ×1 | ×1 | 300 | 480 | only chases/shoots if you're close |
| 2 | Aggressive | ×1.5 | ×1.3 | 450 | 700 | |
| 3 | Dangerous | ×2.2 | ×1.7 | 650 | 1100 | packs: one spotting you alerts the rest |
| 4 | Lethal | ×3.2 | ×2.1 | 1000 | never | hunts you anywhere, sprints to close in |
| 5 | Deadly | ×4.5 | ×2.6 | 1500 | never | as 4, faster than you on foot unless you have boosters |

Higher threat also means faster and more frequent shots and more hostiles per world (+2 per level above 2). Top speed is capped relative to your run speed (210), so you can still flee. Hostiles show a colored "Lv N" tag (with "!" when a hunter is after you). Worlds at threat 3+ warn you on touchdown, and the planet info shows the threat once you've met its hostiles or scanned it with Mk2+.

## Orbits & the planet card
Coast slowly (under ~70 speed, no throttle or turning) within 350 of a planet's surface for a moment and your ship settles into a slow orbit (`ORBIT_SPEED`, `ORBIT_CAPTURE` in `js/game.js`). W, A/D or a maneuver breaks orbit; you can still shoot while orbiting.
**E** opens the planet card: the old landing screen, docked to the right side (`#landing.orbit-card` in `index.html`), while the ship keeps orbiting behind it. You can't be hurt while it's open. **E / Esc** or "Back to the helm" closes it (you stay in orbit). **Explore surface** plays the descent animation down to the surface; coming back, the ship climbs out of the planet into orbit with the card open again.

## Resources, trade goods & economies (`js/planets.js`)
- **27 raw materials.** Each planet type has its 3 old natives plus 1–2 extras from its own list (`EXTRA`). Rare tier-3 materials (uranium, platinum, raw diamonds, plasma gel) get likelier the farther out you go; tier-4 Dark Matter and Aether Bloom only appear past 60k.
- **10 trade goods** (rations, textiles, star spice, machinery, medicine, electronics, weapon parts, luxury goods, robotics, alien artwork). They can't be mined, only bought and sold at spaceports.
- **Economies:** every spaceport has one (`ECONOMIES`: agricultural, mining, industrial, high-tech, frontier, resort; Haven is a trade hub). It sells its products cheap and pays 1.5–2× for what it wants. This is shown on the planet card and market. Prices can never be bought and resold for profit at the same port.
- New material/economy dice use their own seeds, so existing planets keep their old natives, aliens and ruins.

## Shops, upgrades & weapons
- **Distance-gated stock** (`stockFor`): items with `minDist` are only sold that far from Haven, and items with `stock` are only carried by some shops. Ship upgrades sell up to their `near` level anywhere, plus one more level per 12k from Haven.
- **Upgrade caps:** engine / thrusters / cannons / hull 10, cargo 12, pack 6, shield 6 (up to 220), point defense 4 (68%), warp drive Mk3 (250k), warp cell tank 5. Each level costs 60% more than the last.
- **New pilot weapons:** Needler SMG, Ion Blaster (8k+), Marksman Rifle (12k+, pierces), Grenade Launcher (15k+), Plasma Shotgun (25k+), Heavy Repeater (40k+), Singularity Lobber (60k+). New gear: Combat Armor (+120 health, 18k+).
- **New ship weapons:** Gatling Blaster (10k+), Storm Laser Array (20k+), Plasma Lance (30k+, pierces), Hellfire Flak (35k+), Ion Cannon (50k+), Swarm Pods (20k+, 4 homing missiles), Nova Torpedo (45k+, huge blast).

## Astronauts & companions (`js/crew.js`)
Your astronaut and pet are drawn in code as pixel art (no image files), with idle, walk, aim (follows the mouse), shoot (recoil + muzzle flash) and hurt animations.
**Suits:** Pathfinder, Void Ranger (streaming scarf), Star Diver (fishbowl helmet, jetpack), Ironclad (power armor), Nebula Mystic (robes, orbiting moons), Unit-7 (robot with a reacting screen-face), each in 8 colors.
**Companions** follow you on planet surfaces, each with a perk:
- Robo-Pup (Digger): harvesting 30% faster.
- Orbie (Guardian): zaps the nearest hostile within 300 every ~1 s.
- Comet the Space Cat (Lucky): 1 in 5 harvests gives an extra unit.
- Goober (Medic): heals 5/s after 4 s without taking damage.
- Vix the Star Fox (Scout): hostiles notice you from 25% closer, and it yips when one starts chasing you.

Pick them on the New Game screen, or change them anytime in the Pilot Record (K). Saved in `meta.look`. Any `<canvas data-crew="suit|pet" data-k=… data-c=… data-state=…>` animates itself.

## Marker colors
Course markers (radar line + arrow, the pointer around your ship, the line under the radar) are colored by what they point to (`WP_COLORS` in `js/game.js`): **home** light blue, **missions** yellow, **wars** (invasions, warlord bounties) red, **planets you marked** from the database green, derelict signals orange. Active **fleet battles** always get their own red ⚔ marker on the radar and a red pointer around your ship.

## Item & gear icons (`js/icons.js`)
`assets/items/gear.png` is an 8×7 atlas of 64px icons for every pilot weapon, suit and gear piece, tool, ship upgrade and ship weapon. It was sliced from `gear_source.png`: grey tiles removed, and the generator's extra duplicate row 5 skipped. These icons appear on shop cards, in Hold & Gear, and next to your equipped ship weapons on the flight panel.
`assets/items/items.png` is a 6×7 atlas of 64px icons (sliced from the AI-generated `items_source.png`, black background removed) for all 27 raw materials, 10 trade goods, warp cells and the 4 ammo types. They're used in the market, cargo panel, Hold & Gear, home storage, planet database, economy lines, shipyard ammo cards and as surface deposits. `Icons.html(key, size)` / `Icons.dot(key)` for menus, `Icons.draw(ctx, key, x, y, size)` for the canvas; `ORDER` maps cells to keys. Unknown keys fall back to the old colored dot.

## Sound effects (`js/sfx.js`)
45 sound effects, all synthesized live with the Web Audio API (no audio files): ship guns per weapon type, enemy fire, hits, explosions, boss death, hull/shield hits, pickups, credits, level-up, mission complete, scanning, warp, slide/backflip, orbit, landing descent, boss alarm, on-foot weapons, alien hits/deaths/spit, digging, harvesting, pet zap/yip, and UI clicks/purchases/errors. Sounds from other ships and aliens get quieter and pan left/right with distance (`Sfx.setListener`). Settings → Audio → Sound effects / Interface sounds volume (Master applies too). Each sound has a repeat limit (`gap`, `max`) so rapid fire doesn't pile up. Tune a sound by editing its entry in `SOUNDS`.

## Fleet mode (AI wingmen)
Hire up to 3 wingmen at any Shipyard (Fleet section; each one costs 60% more than the last). Each gets a callsign and flies one of the six player ship models. **G** toggles fleet mode:
- **In formation:** wingmen lock into a V behind you, match your speed and heading, warp with you, keep formation while you orbit, and fire when you fire.
- **Flying free:** they escort you and hunt hostiles on their own (circle-strafing up close).
- **Boss battles:** enter in fleet mode and your wingmen come along. The boss gets 2× health, 1.5× escorts, attacks 30% more often and pays 1.5×. Everyone flies independently, half the boss's attacks target a random wingman, and escorts go for whichever of your ships is nearest.

Wingmen take hits from enemy fire and beams. A downed wingman ejects and rejoins when you dock at Haven (or respawn). They're repaired at any spaceport. Saved in `Profile.data.fleet`. Each fleet member is a `{ data, ship, slot }` slot, built so a real player could fill it once multiplayer exists.

## Multiplayer (`server/server.js`, `js/net.js`)
**Server:** plain Node 18+, no dependencies, so there's nothing to install. It serves the game files and runs the WebSocket game server at `/ws` on the same address. Run it locally with `npm start` (or `node server/server.js`), then open http://localhost:8080. `/health` shows rooms and players.

**How it works:** every player flies their own ship and simulates their own NPCs. The server keeps *rooms* (hosted galaxies with an invite code like `NEBULA-42`), relays each player's state 10×/s, relays events (shots, chat, boss fights) and tracks fleets of up to 4 pilots.

**In the game:**
- **Online menu:** *Host* puts your galaxy online (public, friends or private, optional password, max players). *Join* uses a code or the public list.
- **Your pilot travels:** joining someone else's galaxy brings your pilot, ship, gear, credits and level. Things tied to a galaxy (charted planets, ruins, missions, standings, position) are kept separately per galaxy (`Profile.prepareGalaxy`), and solo play swaps you back to your home galaxy.
- **What you see:** other pilots' ships (cyan, with name and level) and their shots, which are harmless unless the host allowed PvP. You also see their astronauts on the same planet surface, and they show on the radar. The online panel (bottom-right) lists pilots and chat. Press **Enter** to talk.
- **Fleets:** **V** invites the nearest pilot, **Y** accepts, **X** leaves. Followers press **G** to lock into formation on the leader: they hold a slot, follow warps, and fire when they fire.
- **Fleet boss fights:** when a fleet leader engages a planet boss, every fleet pilot in open space is pulled into the same battle. The boss is 2× strength. The leader runs the real boss and relays its position, escorts, bullets and beams; everyone else fights a copy, and their hits are sent to the leader. All pilots fly independently and the boss spreads its attacks across the fleet. Everyone gets the win and the rewards.

### Putting it online with Render (free)
1. Put the whole `game` folder in a GitHub repository. On github.com: New repository → "uploading an existing file" → drag in everything *inside* the `game` folder (index.html, js, assets, server, package.json, render.yaml).
2. On render.com: New → **Web Service** → connect that repository. Render reads `render.yaml` (or set it by hand: Runtime **Node**, Build command `echo no build`, Start command `node server/server.js`, Instance type **Free**).
3. When it's live you get an address like `https://space-pilot-xxxx.onrender.com`. That's your game: open it, and Online works automatically (no server address needed). Send friends the same link.
4. Free Render services sleep after ~15 minutes with nobody connected; the first visit after that takes about a minute to wake up.
5. The game can still be played from files or elsewhere and point at the server: Settings → Online → Game server address `wss://space-pilot-xxxx.onrender.com/ws`.

## Base raids & rare artifacts (`js/relics.js`)
- New mission type **Base raid** (🏴, internal type `assault`). It shows up on spaceport mission boards (about 75%) and on the encrypted network (about 50%).
- **Target:** a wild (non-spaceport) planet. The planet card shows a raid banner with a **Storm the outpost** button; Explore surface works too.
- **The outpost:** a walled compound about 1,000 units from your ship, marked on the surface radar. It holds a garrison of gunners, brawlers and slashers, defense turrets, and at ☠☠☠+ a Raid Captain (a big cyclops). The whole base wakes up when you get close.
- **Difficulty 1–5 (☠):** `1 + floor(distance/22k + (pilotLevel-1)/50 + random*0.8)`. Garrison size = 5 + 3×diff, turrets = diff + 1, and every defender is scaled by the threat table, so late-game raids are brutal.
- Kill every defender, hold **E** at the vault for about 3 s, then get back to the ship to finish. Leaving early or blacking out forfeits the artifact.
- **Artifacts:** 11 stats (hull, shield, speed, fire rate, pilot HP, pilot damage, harvest, scan range, cargo, credits, XP). Rarity is Rare, Epic or Legendary; tougher raids roll better. You can attune up to 3 at once in **Hold & Gear → Rare artifacts** and sell the rest at spaceports.
- **Tuning:** `STATS` ranges and legendary/epic odds are in `js/relics.js`; the garrison is built in `buildRaid()` in `js/surface.js`.

## Throttle lock (double-tap W)
- **Double-tap W** to lock the engines on. Double-tap W again, or tap **S**, to cut them; holding **S** still brakes.
- While the lock is on, the HUD shows a green **● ON** next to VELOCITY.
- The lock cuts automatically when you enter orbit, land or die.
- The script tags in index.html have `?v=` version tags so browsers load fresh files after an update. Bump the version when you change the JS.

## New world types (11 more, 17 total)
About half of all planets are now one of the newer types. They're chosen with their own dice, so names and positions stay the same; planets that keep an original type stay exactly as before. Some types only appear far from Haven.

| Type | From | Hazard / twist | Common resources |
|---|---|---|---|
| Lava World | anywhere | Extreme heat; **lava pools** burn through any suit | obsidian, sulfur, iron (+ magma core) |
| Ice World | anywhere | Extreme cold; **slippery ground**, so you slide | water ice, cryo crystal, helium |
| Jungle World | anywhere | Safe air, packed with predator plants and ambushers | herbs, kelp, ghost orchid |
| Crystal World | 8k+ | No air (50%); crystal shards everywhere, shard wisps | crystals, cryo crystal, silicon |
| Storm World | 6k+ | **Lightning**: a ring warns you, then it strikes (34 dmg; hurts aliens too) | helium, storm cell, ice |
| Radioactive World | 12k+ | Radiation: needs the new **Rad Suit** (Outfitter, 700 cr) | uranium, sulfur, iron |
| Fungal World | anywhere | Drifting spore clouds; toxic spores (40%); lots of mushroom folk | glow spores, glowcap mycelium, herbs |
| Ruin World | 20k+ | Always has a dig site guarded by sentinels | salvage scrap, ancient alloy, iron |
| Living World | 30k+ | **Hostiles grow back** every 18 s | heartseed, herbs, amber (+ aether bloom) |
| Shattered World | 40k+ | No air, low gravity; **chasms** you can't cross; dark matter (50%) | platinum, titanium, crystals |
| Derelict Station | 15k+ | No air; metal decks and cargo crates; humanoid squatters | salvage scrap, ancient alloy, copper |

- **New resources:** Salvage Scrap, Glowcap Mycelium, Cryo Crystal, Ghost Orchid, Magma Core, Storm Cell, Ancient Alloy and Heartseed. Spaceport economies now want some of them too.
- **Art:** the space planet art for these types (`assets/planets/Lava.png` etc.) was generated in code by a small Python script.
- **Code:** the types are defined in `World.PLANET_TYPES` (with a `min` distance). Their data lives in `js/planets.js`: NATIVE, EXTRA, ECON_BY_TYPE, KIND_BY_TYPE, ART, plus the hazard block in `details()`. The surface features are `buildFeatures` / `updateFeatures` in `js/surface.js`.

## New aliens for the new worlds (`js/codealien.js`)
Nine more code-drawn body types. Each is the most common creature on its world type (KIND_BY_TYPE in `js/planets.js`):
- **Magma Salamander:** Lava worlds. Melee; rears up and breathes fire.
- **Frost Brute:** Ice worlds. Hunched ape that drags its knuckles; heavy ground slam.
- **Spore Puffer:** Fungal worlds. Floats; spits stinging spore dust.
- **Storm Eel:** Storm worlds. Flying serpent; shoots lightning bolts.
- **Sentry Drone:** Derelict stations and Ruin worlds. Hovering robot; fires red lasers.
- **Flesh Maw:** Living and Jungle worlds. Rooted ambusher; lashes out its tongue.
- **Crystal Beetle:** Crystal worlds. Armored charger with crystal spires.
- **Rad Mutant:** Radioactive worlds. Lumpy, glowing, with a giant arm; spits radioactive goo.
- **Void Ray:** Shattered worlds. Starry manta; fires void orbs.

There are four new shot types to match: `bolt`, `laser`, `goo` and `orb`.

## New-world suits, tools, resources & goods
**Required suits** (Outfitter). A missing suit causes hazard damage every second, like the old suits. The Precursor Exosuit and the Shroud still cover everything.

| Hazard | World | Suit | Price | Sold from |
|---|---|---|---|---|
| Lava fields | Lava | Magma Suit (also cuts lava-pool burns by 75%) | 950 | anywhere |
| Deep freeze | Ice | Cryo Suit | 800 | anywhere |
| Crystal resonance | Crystal | Resonance Helm | 750 | 6k+ |
| Electrical storms | Storm | Insulated Storm Suit (lightning does half damage) | 900 | 5k+ |
| Deadly radiation | Radioactive | Rad Suit | 700 | 8k+ |
| Spore clouds | Fungal | Spore Filter Mask | 450 | anywhere |
| Acidic mist | Living | Bio-Seal Suit | 1,400 | 22k+ |
| Void exposure | Shattered | Void Suit (plus Vacuum Suit) | 2,200 | 30k+ |

**Optional gear:** Ice Cleats (300; no sliding on ice) and the Lightning Rod Pack (1,200; lightning rarely lands near you).

**New tool:** the **Thermal Lance** (Tool Shop, 2,200, 5k+). You need it to cut Magma Core, Ancient Alloy, Thunder Glass and Gravity Shards (resource `tool: 'lance'`).

**More raw resources:** Snow Lichen, Vine Silk, Jungle Resin, Power Cell, Spore Truffle, Prism Shard, Fire Opal, Living Ichor, Ancient Circuit, Isotope Gel, Thunder Glass, Data Core and Gravity Shard. Each new world type has its own (EXTRA in planets.js).

**More trade goods:** Holo-Vids (Resorts make them), Stim Packs (Trade Hubs), Fusion Cells (Industrial) and Terraform Kits (High-Tech). Frontier, Mining and Agricultural ports want them.

**Icons:** these all use the optional sheet `assets/items/worlds.png` (6×6, order listed in `js/icons.js`). Until that file exists, they show as colored dots.

## Civilizations, trainers, elder quests & caves
**Towns and advanced cities.** These are planets with friendly aliens, made with their own dice; Derelict Stations never have one. About 22% are **towns** and 14% are **advanced cities** (cities only past 5k). Each one has a people (little green men, lizardfolk, mantids or cyclopes), buildings (towers, domes and halls in a city; huts and domes in a town), wandering citizens, and two special NPCs in the plaza:
- **🎓 Trainer:** teaches 2 of 7 permanent skills. Towns teach up to level 2 and cities up to level 3. The cost is 1,500 × 2.5^level.
  - Marksmanship: +15% pilot damage per level.
  - Prospecting: +25% harvest speed.
  - Survivalist: -25% hazard, lava and lightning damage.
  - Field Medic: heal 1.5 HP/s on planets.
  - Fleet-Footed: +10% walking speed.
  - Toughness: +25 HP.
  - Gunnery: ship guns fire 8% faster.
- **📜 Elder:** gives up to 2 quests per city. Each quest is one of:
  - *Bring N of a resource* the planet doesn't have (counts your pack and ship hold).
  - *Slay the lord of a cave* on a nearby planet. The course is marked for you.

  Rewards are credits, XP, karma and a **rare item no shop sells**.

**Caves.** About 16% of other planets have one, marked 🕳 on the planet card and in space once scanned. Walk into the cave mouth and press E:
- **Inside:** a dark cavern (light only around you), glowing crystals, rich ore, hostile spawn, and the **cave lord**, a 2.3× sized boss scaled by ☠ difficulty.
- **The lord:** has a health bar, fires rings of shots and becomes **ENRAGED** at half health, calling for help.
- **The hoard:** killing the lord drops a chest with credits, rare materials, a good chance of **cave-only gear** and a chance of a raid-style artifact.
- **Afterwards:** the lord stays dead (`cavesCleared`). Head for the shaft of light to leave.

**Rare gear (quests and caves only):** Arc Caster, Cryo Rifle, Void Bow, Magma Cannon, Spine Launcher, Personal Shield Belt (+80 HP), Jet Boots (+35% speed), Grav Gloves (+8 pack), Bone Plate Armor (+60 HP) and Quantum Drill (near-instant mining that also cuts Thermal Lance materials). For now these borrow similar icons (ALIAS in `js/icons.js`).

**Code:** data is in `js/planets.js` (SKILLS, SPECIALS and `details().civ` / `.cave`). The gameplay is in `js/surface.js` (buildCity, the trainer/elder panel, enterCave / updateCave / openChest).

## Space stations (`stationDetails` in planets.js, bar & upgrades in landing.js)
- **Where:** rare orbital stations (type 17, `planet.station`) appear only in empty systems, using their own dice, so no planets change. They start past 4.5k and get more common and better equipped farther out.
- **Tier:** 1 + floor(distance / 18k), up to 4. Tier 1 stations sit near 4.5–18k, tier 2 near 18–36k, and so on.
- **Docking:** stations spin slowly in space; you can orbit and dock like a planet. There's no surface, but they have every shop, a market and a mission board.
- **🍸 Bar:** 3–5 patrons (code-drawn aliens), with new faces every 20 minutes. Buy one a drink for a tip about:
  - a **hidden stash**: an X on that planet's surface; hold E to dig up credits, rare materials and maybe rare gear or an artifact
  - a **boss-guarded world**
  - a **cave**
  - an **advanced city**
  - **unlooted ruins**

  Each tip charts the planet and marks your course.
- **🔧 Upgrade Center:** permanent mods, never lost. Max level = the station's tier. Cost = base × 2^level.
  - Ship: Overclocked Reactor (fire rate), Hull Armor Weave, Shield Capacitor, Vector Thrusters and Cargo Compressor.
  - Pilot weapons: Weapon Tuning (damage) and Rapid Chamber (fire rate).
  - Phase Rounds (every shot pierces) are only sold at tier 3+ stations.
  - The Barrel Splitter (+1 projectile) is only sold at tier 4 stations.
