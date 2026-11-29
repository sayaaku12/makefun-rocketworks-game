// Deterministic staged scenes for screenshots: ?shot=<name>&seed=<n>.
// Each shot builds a fixed world, steps the physics a fixed number of
// fixed timesteps, then freezes — so the same seed always renders the
// same pixels. Shots: start (title), play (mid-flight), crash (breakup),
// end (landing success).
import { buildDefaultRocket, rocketCenter } from './parts.js';
import { STEP } from './physics.js';

function stepN(game, n, throttle) {
  for (let i = 0; i < n; i++) {
    game.state.throttle = throttle ? 1 : 0;
    game.physicsStep(STEP);
  }
  game.state.throttle = 0;
}

export function applyShot(game, name, seed) {
  const s = game.state;
  game.seed = seed;
  s.frozen = true; // freeze after staging: pixel-identical every load
  if (name === 'start' || name === 'title') {
    game.resetToBuild();
    s.mode = 'title';
    game.updateCamera(true);
    return;
  }
  if (name === 'play') {
    game.resetToBuild();
    game.launch();
    stepN(game, 110, true); // ~1.8 s of full-throttle climb — rocket still big in frame
    game.state.throttle = 1; // keep the flame + THROTTLE 100% in the frozen frame
    game.updateCamera(true);
    return;
  }
  if (name === 'crash') {
    game.resetToBuild();
    game.launch();
    stepN(game, 150, true);
    // Snap the stack apart mid-air, then let debris tumble.
    const parts = s.parts.filter((b) => !b.dead);
    for (const c of [...s.world.constraints]) {
      if (game.state.rng() < 0.8) { c.broken = true; }
    }
    s.world.constraints = s.world.constraints.filter((c) => !c.broken);
    const c = rocketCenter(parts);
    s.particles.explosion(c.x, c.y);
    s.particles.explosion(c.x + 30, c.y - 20);
    for (const b of parts) {
      b.vx += (game.state.rng() - 0.5) * 260;
      b.vy += (game.state.rng() - 0.5) * 200 - 60;
      b.av += (game.state.rng() - 0.5) * 6;
    }
    s.mode = 'crashed';
    s.crashSpeed = 42;
    stepN(game, 6, false); // short tumble, then a fresh fireball right on the
    const c2 = rocketCenter(parts); // debris so it renders at full strength
    s.particles.explosion(c2.x, c2.y);
    s.particles.update(0.22); // spread the fireball (particles only, no physics step)
    s.mode = 'crashed';
    game.updateCamera(true);
    return;
  }
  if (name === 'end' || name === 'landing') {
    game.resetToBuild();
    // Teleport the craft onto PAD B, upright, gentle touchdown.
    const pad = s.terrain.pads[1];
    const parts = s.parts;
    const capsule = parts.find((b) => b.part === 'capsule');
    const gy = s.terrain.groundHeight(pad.x);
    // Lay the stack upright on the pad, standing on its engine.
    const order = ['engine', 'tank', 'tank', 'capsule'];
    let y = gy;
    for (const id of order) {
      const b = parts.find((p) => p.part === id && !p.used);
      if (!b) continue;
      b.used = true;
      y -= b.r;
      b.x = pad.x; b.y = y; b.vx = 0; b.vy = 0; b.angle = 0; b.av = 0;
      y -= b.r;
    }
    for (const b of parts) { if (!b.used) { b.x = pad.x + 60; b.y = gy - b.r; b.vx = 0; b.vy = 0; b.angle = 0.3; } }
    for (const b of parts) delete b.used;
    s.mode = 'landed';
    s.landedPad = 1;
    s.landedSoft = true;
    s.maxAlt = 512;
    s.chuteDeployed = true;
    const cc = rocketCenter(parts);
    s.rocketCenterX = cc.x;
    s.rocketTopY = Math.min(...parts.map((b) => b.y - b.r));
    s.rocketVel = { x: 0, y: 0 };
    s.particles.confetti(cc.x, cc.y - 120);
    s.particles.smoke(pad.x, gy - 10, 10, 40);
    game.updateCamera(true);
    return;
  }
  // Unknown shot name: fall back to the title scene.
  game.resetToBuild();
  s.mode = 'title';
  game.updateCamera(true);
}
