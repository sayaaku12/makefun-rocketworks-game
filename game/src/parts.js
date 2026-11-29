// Part catalog and rocket assembly. Every buildable part is a physics body;
// neighbours placed close together are bolted with snap-able joints.
import { makeBody, makeConstraint } from './physics.js';

export const PARTS = {
  capsule: { id: 'capsule', name: 'Capsule', r: 26, mass: 60, fuel: 0, thrust: 0, color: '#e8e4d8', dark: '#b9b2a0', desc: 'Crew pod — keep it intact', key: '1' },
  tank:    { id: 'tank',    name: 'Tank', r: 20, mass: 30, fuel: 120, thrust: 0, color: '#e2574c', dark: '#a83a32', desc: '+120 fuel', key: '2' },
  engine:  { id: 'engine',  name: 'Engine', r: 18, mass: 28, fuel: 0, thrust: 60000, color: '#3d4451', dark: '#232833', desc: 'Thrust! Burns fuel', key: '3' },
  fin:     { id: 'fin',     name: 'Fin', r: 14, mass: 9, fuel: 0, thrust: 0, color: '#f2a541', dark: '#b57a24', desc: 'Steady flight', key: '4' },
  wheel:   { id: 'wheel',   name: 'Wheel', r: 16, mass: 16, fuel: 0, thrust: 0, color: '#2b2f38', dark: '#171a20', desc: 'Rolls on the ground', key: '5' },
  strut:   { id: 'strut',   name: 'Strut', r: 9, mass: 6, fuel: 0, thrust: 0, color: '#8a93a6', dark: '#5d6577', desc: 'Light connector', key: '6' },
  chute:   { id: 'chute',   name: 'Chute', r: 14, mass: 7, fuel: 0, thrust: 0, color: '#7ec8e3', dark: '#4d93ad', desc: 'Press P to deploy', key: '7' },
  ball:    { id: 'ball',    name: 'Ball', r: 18, mass: 24, fuel: 0, thrust: 0, color: '#9aa7bd', dark: '#6b7688', desc: 'Heavy, bouncy', key: '8' },
  crate:   { id: 'crate',   name: 'Crate', r: 20, mass: 26, fuel: 0, thrust: 0, color: '#c98f4e', dark: '#96682f', desc: 'Stackable cargo', key: '9' },
};

export const PART_ORDER = ['capsule', 'tank', 'engine', 'fin', 'wheel', 'strut', 'chute', 'ball', 'crate'];

let nextId = 1;

export function spawnPart(world, partId, x, y, stage) {
  const def = PARTS[partId];
  const body = makeBody({
    x, y, r: def.r, mass: def.mass, kind: partId === 'ball' || partId === 'crate' ? 'prop' : 'part',
    part: partId, stage: stage || 0, color: def.color, label: def.name, id: nextId++,
  });
  body.fuel = def.fuel;
  body.thrust = def.thrust;
  body.dragK = partId === 'chute' ? 0.00012 : 0.00012;
  world.addBody(body);
  return body;
}

// Bolt a new part to every nearby part (within snap range) with a joint.
export function boltToNeighbours(world, body, snapRange) {
  let bolted = 0;
  for (const other of world.bodies) {
    if (other === body || other.dead || other.fixed) continue;
    const d = Math.hypot(other.x - body.x, other.y - body.y);
    if (d < snapRange) {
      const dx = other.x - body.x, dy = other.y - body.y;
      const len = Math.hypot(dx, dy) || 1;
      // Anchor at the shared edge midpoint, in each body's local frame.
      const mx = (dx / len) * (body.r * 0.55), my = (dy / len) * (body.r * 0.55);
      const ox = -(dx / len) * (other.r * 0.55), oy = -(dy / len) * (other.r * 0.55);
      world.addConstraint(makeConstraint(body, other, mx, my, ox, oy, 0.5));
      bolted++;
    }
  }
  return bolted;
}

// The starter craft every player (and every staged screenshot) begins from:
// capsule on top, two tanks, one engine, two fins, a parachute.
export function buildDefaultRocket(world, cx, groundY) {
  const parts = [];
  const place = (id, dy, stage) => {
    const def = PARTS[id];
    const y = groundY - def.r - dy;
    const b = spawnPart(world, id, cx, y, stage);
    parts.push(b);
    return b;
  };
  const capsule = place('capsule', 124, 0);
  const tank1 = place('tank', 80, 0);
  const tank2 = place('tank', 38, 1);
  const engine = place('engine', 0, 1);
  const finL = spawnPart(world, 'fin', cx - 30, groundY - 18, 1);
  const finR = spawnPart(world, 'fin', cx + 30, groundY - 18, 1);
  const chute = spawnPart(world, 'chute', cx, groundY - 194, 0);
  parts.push(finL, finR, chute);
  // Bolt the stack vertically: each joint joins the lower edge of the upper
  // part to the upper edge of the part below it.
  const bolt = (a, b) => world.addConstraint(makeConstraint(a, b, 0, a.r * 0.55, 0, -b.r * 0.55, 0.5));
  bolt(capsule, tank1);
  bolt(tank1, tank2);
  bolt(tank2, engine);
  world.addConstraint(makeConstraint(engine, finL, -14, 6, 10, -4, 0.5));
  world.addConstraint(makeConstraint(engine, finR, 14, 6, -10, -4, 0.5));
  world.addConstraint(makeConstraint(capsule, chute, 0, -capsule.r * 0.7, 0, chute.r * 0.7, 0.5));
  return parts;
}

export function rocketFuel(parts) {
  return parts.reduce((s, b) => s + (b.fuel || 0), 0);
}
export function rocketMass(parts) {
  return parts.reduce((s, b) => s + (b.dead ? 0 : b.mass), 0);
}
export function rocketCenter(parts) {
  const live = parts.filter((b) => !b.dead);
  if (!live.length) return { x: 0, y: 0 };
  let x = 0, y = 0, m = 0;
  for (const b of live) { x += b.x * b.mass; y += b.y * b.mass; m += b.mass; }
  return { x: x / m, y: y / m };
}
