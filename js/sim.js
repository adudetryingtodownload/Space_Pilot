// sim.js — ship physics + bullets.
// SHARED CODE: pure game rules, no drawing, no keyboard. Ships are driven by a small
// "input" object { left, right, thrust, brake, fire }. That same object is what a
// multiplayer client would send to the server, so this file can move server-side as-is.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Sim = factory();
})(this, function () {
  'use strict';

  const STEP = 1 / 60; // fixed simulation tick (seconds)

  // Tuning knobs for the player ship. NPC factions override some of these.
  const DEFAULT_STATS = {
    turnRate: 3.4,      // radians/sec at full turn
    turnResponse: 12,   // how snappily turning starts/stops
    thrust: 560,        // acceleration while holding W (units/sec²)
    brake: 750,         // deceleration while holding S
    maxSpeed: 720,
    drag: 0.22,         // gentle space friction so you slowly coast to a stop
    fireCooldown: 0.14,
    bulletSpeed: 1250,
    bulletLife: 1.0,
    gunOffset: 14,      // left/right gun spacing
    noseOffset: 30,
    hp: 3,
    assistAccel: 950,   // side/retro thrusters used by the lock-on autopilot
  };

  // angle 0 = facing up (sprites are drawn nose-up), clockwise positive
  function forward(a) { return { x: Math.sin(a), y: -Math.cos(a) }; }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  let nextId = 1;
  function makeShip(x, y, angle, statOverrides) {
    const stats = Object.assign({}, DEFAULT_STATS, statOverrides || {});
    return {
      id: nextId++, x, y, vx: 0, vy: 0, angle: angle || 0, angVel: 0,
      px: x, py: y, pa: angle || 0, // previous tick (for smooth rendering)
      hp: stats.hp, cooldown: 0, gunSide: 1, thrusting: false, braking: false,
      stats,
    };
  }

  function stepShip(s, input, dt, bulletsOut) {
    const st = s.stats;
    s.px = s.x; s.py = s.y; s.pa = s.angle;

    // turning (smoothed)
    // turning: either manual (left/right) or auto-aim at an angle (input.aim, used by lock-on)
    let wantAngVel;
    if (typeof input.aim === 'number') {
      const d = wrapAngle(input.aim - s.angle), cap = st.turnRate * 1.3;
      wantAngVel = Math.max(-cap, Math.min(cap, d * 8));
    } else {
      wantAngVel = ((input.right ? 1 : 0) - (input.left ? 1 : 0)) * st.turnRate;
    }
    s.angVel += (wantAngVel - s.angVel) * Math.min(1, dt * st.turnResponse);
    s.angle = wrapAngle(s.angle + s.angVel * dt);
    if (Math.abs(s.pa - s.angle) > Math.PI) s.pa = s.angle; // avoid lerp glitch at wrap

    const f = forward(s.angle);
    s.thrusting = !!input.thrust;
    s.braking = !!input.brake;
    if (input.thrust) { s.vx += f.x * st.thrust * dt; s.vy += f.y * st.thrust * dt; }
    if (input.brake) {
      const sp = Math.hypot(s.vx, s.vy);
      if (sp > 0) { const d = Math.min(sp, st.brake * dt); s.vx -= (s.vx / sp) * d; s.vy -= (s.vy / sp) * d; }
    }
    // assist thrusters: push in any direction (input.assist = desired acceleration {x,y})
    if (input.assist) {
      let ax = input.assist.x, ay = input.assist.y;
      const m = Math.hypot(ax, ay);
      if (m > st.assistAccel) { ax *= st.assistAccel / m; ay *= st.assistAccel / m; }
      s.vx += ax * dt; s.vy += ay * dt;
      if (m > 150) s.thrusting = true;
    }
    const k = Math.exp(-st.drag * dt);
    s.vx *= k; s.vy *= k;
    const sp = Math.hypot(s.vx, s.vy);
    if (sp > st.maxSpeed) { s.vx *= st.maxSpeed / sp; s.vy *= st.maxSpeed / sp; }

    s.x += s.vx * dt; s.y += s.vy * dt;

    // guns
    s.cooldown -= dt;
    if (input.fire && s.cooldown <= 0 && bulletsOut) {
      s.cooldown = st.fireCooldown;
      s.gunSide *= -1;
      const side = { x: Math.cos(s.angle), y: Math.sin(s.angle) }; // right-hand vector
      const bx = s.x + f.x * st.noseOffset + side.x * st.gunOffset * s.gunSide;
      const by = s.y + f.y * st.noseOffset + side.y * st.gunOffset * s.gunSide;
      bulletsOut.push({
        owner: s.id, x: bx, y: by, px: bx, py: by, angle: s.angle,
        vx: s.vx + f.x * st.bulletSpeed, vy: s.vy + f.y * st.bulletSpeed,
        life: st.bulletLife,
      });
    }
  }

  function stepBullets(bullets, dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.px = b.x; b.py = b.y;
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0) bullets.splice(i, 1);
    }
  }

  return { STEP, DEFAULT_STATS, makeShip, stepShip, stepBullets, forward, wrapAngle };
});
