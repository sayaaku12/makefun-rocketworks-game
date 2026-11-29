// Terrain, launch pad and landing pads. The ground is a seeded rolling
// hillside that stays flat at the launch pad and at each landing pad.
import { makeRng } from './rng.js';

export const GROUND_Y = 0; // world y of flat ground (up is -y)

export function makeTerrain(seed) {
  const rng = makeRng(seed);
  const hills = [];
  for (let i = 0; i < 5; i++) {
    hills.push({ amp: 26 + rng() * 42, freq: 0.0009 + rng() * 0.0016, phase: rng() * 6.28 });
  }
  const pads = [
    { x: 0, w: 220, label: 'PAD A — HOME' },
    { x: 640, w: 170, label: 'PAD B — 640 m' },
    { x: -760, w: 170, label: 'PAD C — 760 m' },
    { x: 1350, w: 190, label: 'PAD D — 1350 m' },
  ];
  function flatNear(x) {
    if (Math.abs(x) < 150) return true;
    for (const p of pads) if (Math.abs(x - p.x) < p.w / 2 + 60) return true;
    return false;
  }
  function groundHeight(x) {
    if (flatNear(x)) return GROUND_Y;
    let h = 0;
    for (const hill of hills) h += hill.amp * Math.sin(x * hill.freq + hill.phase);
    // Ease hills in from the flat zones with a smoothstep, so there is no cliff edge.
    const edge = Math.min(
      Math.abs(Math.abs(x) - 150) / 260,
      ...pads.map((p) => Math.abs(Math.abs(x - p.x) - (p.w / 2 + 60)) / 260),
    );
    const e = Math.max(0, Math.min(1, edge));
    return GROUND_Y - (e * e * (3 - 2 * e)) * Math.max(0, h);
  }
  return { hills, pads, groundHeight, flatNear };
}

// Altitude in metres: 10 px = 1 m.
export function altitudeMetres(y) { return Math.max(0, Math.round(-y / 10)); }
export function distanceMetres(x) { return Math.round(Math.abs(x) / 10); }
