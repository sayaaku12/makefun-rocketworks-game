// Challenge mode: missions give free play a goal — reach an altitude, then
// bring the capsule down gently on a named pad. Progress is checked live.
export const MISSIONS = [
  { id: 'hop', name: 'First Hop', targetAlt: 150, pad: 0, reward: 'Reach 150 m and land on PAD A', hint: 'Hold W to burn, tap A/D to steer, P for the chute.' },
  { id: 'high', name: 'High Flyer', targetAlt: 500, pad: 0, reward: 'Reach 500 m and land on PAD A', hint: 'Two tanks, full throttle, then cut and coast.' },
  { id: 'far', name: 'Cross-Country', targetAlt: 200, pad: 1, reward: 'Reach 200 m and land on PAD B (640 m east)', hint: 'Tilt east with D while burning, then glide down.' },
  { id: 'farwest', name: 'West Run', targetAlt: 200, pad: 2, reward: 'Reach 200 m and land on PAD C (760 m west)', hint: 'Tilt west with A. The chute saves a hard landing.' },
  { id: 'summit', name: 'Summit Run', targetAlt: 1000, pad: 3, reward: 'Reach 1000 m and land on PAD D (1350 m east)', hint: 'Big stack, stage with X, save fuel for the landing burn.' },
];

export function checkMission(mission, state) {
  // state: { maxAlt, landedPad, landedSoft }
  if (!mission) return { done: false, reached: false };
  const reached = state.maxAlt >= mission.targetAlt;
  const done = reached && state.landedPad === mission.pad && state.landedSoft;
  return { done, reached };
}

export function missionStatusText(mission, state) {
  const c = checkMission(mission, state);
  if (c.done) return 'MISSION COMPLETE';
  if (c.reached) return 'ALTITUDE REACHED — LAND NOW';
  return `CLIMB TO ${mission.targetAlt} m`;
}
