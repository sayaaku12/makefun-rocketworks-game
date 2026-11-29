// Own deterministic physics engine: circle bodies, distance constraints
// (joints/struts) that can snap under strain, gravity, thrust, drag,
// circle-vs-circle and circle-vs-terrain collisions. Fixed timestep 1/60,
// position-based constraint solving, no external engine.
import { makeRng } from './rng.js';

export const STEP = 1 / 60;
export const GRAVITY = 120; // px/s^2 downward (+y), world: up is -y

export function makeBody(opts) {
  return {
    x: opts.x, y: opts.y, vx: 0, vy: 0,
    angle: opts.angle || 0, av: 0,
    r: opts.r || 16,
    mass: opts.mass || 20,
    invMass: 1 / (opts.mass || 20),
    kind: opts.kind || 'part',
    part: opts.part || null,      // part definition id
    stage: opts.stage || 0,
    fixed: !!opts.fixed,          // pinned bodies (pads, anchors) never move
    restitution: opts.restitution ?? 0.15,
    friction: opts.friction ?? 0.6,
    color: opts.color || '#888888',
    label: opts.label || '',
    dead: false,
    id: opts.id || 0,
  };
}

export function makeConstraint(a, b, ax, ay, bx, by, breakStrain) {
  const dx = (b.x + bx) - (a.x + ax);
  const dy = (b.y + by) - (a.y + ay);
  return {
    a, b, ax, ay, bx, by,
    rest: Math.hypot(dx, dy) || 1,
    breakStrain: breakStrain ?? 0.45,
    broken: false,
    strain: 0,
  };
}

// Anchor point of a body in world space, given a local offset.
export function anchorPoint(body, lx, ly) {
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export class PhysicsWorld {
  constructor(seed) {
    this.bodies = [];
    this.constraints = [];
    this.rng = makeRng(seed || 1234);
    this.groundHeight = (x) => 0; // replaced by world.js terrain
    this.onImpact = null;         // (body, speed) called on hard ground hits
    this.onBreak = null;          // (constraint) called when a joint snaps
    this.time = 0;
  }

  addBody(body) { this.bodies.push(body); return body; }
  addConstraint(c) { this.constraints.push(c); return c; }

  removeBody(body) {
    body.dead = true;
    this.bodies = this.bodies.filter((b) => b !== body);
    this.constraints = this.constraints.filter((c) => c.a !== body && c.b !== body);
  }

  // One fixed step. forces: fn(body) may add accelerations (thrust, drag, wind).
  step(dt, forces) {
    this.time += dt;
    for (const b of this.bodies) {
      if (b.dead || b.fixed) continue;
      b.vy += GRAVITY * dt;
      if (forces) forces(b, dt);
      // Quadratic air drag, stronger for parachutes.
      const dragK = b.dragK ?? 0.00012;
      const sp = Math.hypot(b.vx, b.vy);
      if (sp > 0.01) {
        const d = dragK * sp * sp * dt;
        b.vx -= (b.vx / sp) * d;
        b.vy -= (b.vy / sp) * d;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.av * dt;
      b.av *= (1 - 0.35 * dt); // angular damping
    }
    this.solveConstraints(10);
    this.collideBodies();
    this.collideGround();
    this.constraints = this.constraints.filter((c) => !c.broken);
  }

  solveConstraints(iterations) {
    for (let it = 0; it < iterations; it++) {
      for (const c of this.constraints) {
        if (c.broken) continue;
        const pa = anchorPoint(c.a, c.ax, c.ay);
        const pb = anchorPoint(c.b, c.bx, c.by);
        let dx = pb.x - pa.x, dy = pb.y - pa.y;
        const dist = Math.hypot(dx, dy) || 0.0001;
        const diff = (dist - c.rest) / dist;
        c.strain = Math.abs(dist - c.rest) / c.rest;
        if (c.strain > c.breakStrain) {
          c.broken = true;
          if (this.onBreak) this.onBreak(c);
          continue;
        }
        const w1 = c.a.fixed ? 0 : c.a.invMass;
        const w2 = c.b.fixed ? 0 : c.b.invMass;
        const wSum = w1 + w2;
        if (wSum === 0) continue;
        const corr = 0.6 * diff;
        dx *= corr; dy *= corr;
        if (!c.a.fixed) { c.a.x += dx * (w1 / wSum); c.a.y += dy * (w1 / wSum); }
        if (!c.b.fixed) { c.b.x -= dx * (w2 / wSum); c.b.y -= dy * (w2 / wSum); }
        // Gentle velocity coupling so a stack moves as one craft.
        const relVx = c.b.vx - c.a.vx, relVy = c.b.vy - c.a.vy;
        const along = (relVx * (pb.x - pa.x) + relVy * (pb.y - pa.y)) / dist;
        const imp = along * 0.08;
        if (!c.a.fixed) { c.a.vx += imp * (w1 / wSum) * ((pb.x - pa.x) / dist); c.a.vy += imp * (w1 / wSum) * ((pb.y - pa.y) / dist); }
        if (!c.b.fixed) { c.b.vx -= imp * (w2 / wSum) * ((pb.x - pa.x) / dist); c.b.vy -= imp * (w2 / wSum) * ((pb.y - pa.y) / dist); }
      }
    }
  }

  collideBodies() {
    const bs = this.bodies;
    for (let i = 0; i < bs.length; i++) {
      const a = bs[i];
      if (a.dead) continue;
      for (let j = i + 1; j < bs.length; j++) {
        const b = bs[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const minD = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, ny = dy / d;
        const overlap = minD - d;
        const w1 = a.fixed ? 0 : a.invMass, w2 = b.fixed ? 0 : b.invMass;
        const wSum = w1 + w2;
        if (wSum === 0) continue;
        if (!a.fixed) { a.x -= nx * overlap * (w1 / wSum); a.y -= ny * overlap * (w1 / wSum); }
        if (!b.fixed) { b.x += nx * overlap * (w2 / wSum); b.y += ny * overlap * (w2 / wSum); }
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const e = Math.min(a.restitution, b.restitution);
          const imp = (-(1 + e) * vn) / wSum;
          if (!a.fixed) { a.vx -= imp * w1 * nx; a.vy -= imp * w1 * ny; }
          if (!b.fixed) { b.vx += imp * w2 * nx; b.vy += imp * w2 * ny; }
          // Spin a little on off-centre hits.
          if (!a.fixed) a.av += (nx * rvy - ny * rvx) * 0.002;
          if (!b.fixed) b.av -= (nx * rvy - ny * rvx) * 0.002;
        }
      }
    }
  }

  collideGround() {
    for (const b of this.bodies) {
      if (b.dead || b.fixed) continue;
      const gy = this.groundHeight(b.x);
      if (b.y + b.r > gy) {
        const impact = b.vy;
        b.y = gy - b.r;
        if (b.vy > 0) {
          if (impact > 260 && this.onImpact) this.onImpact(b, impact);
          b.vy = -b.vy * b.restitution;
          if (Math.abs(b.vy) < 18) b.vy = 0;
          b.vx *= (1 - b.friction * 0.25);
          b.av *= 0.7;
        }
      }
    }
  }
}
