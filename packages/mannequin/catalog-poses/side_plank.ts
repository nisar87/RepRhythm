/**
 * Side plank (front view, figure facing the viewer, lying on its near side = viewer's left):
 * hips on the floor, propped on the forearm → hips lifted into a straight line on forearm and the side of the bottom foot.
 */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const r1 = (n: number) => Math.round(n * 10) / 10;
/** Bottom elbow on the floor, under the shoulder; it stays put. */
const ELBOW = { x: 0, y: 5.5 };
/** Bottom (near) arm: upper arm vertical, forearm flat on the floor. */
const PROP_ARM: Limb2 = { upper: 0, lower: 90 };

/** Torso tilted toward the viewer's left by `-t`; legs given relative to the torso line. */
function pose(t: number, legRel: number): Pose {
  return {
    anchor: { joint: 'nearElbow', ...ELBOW },
    torso: t,
    head: t + 8,
    nearArm: PROP_ARM,
    // Top hand rests on the hip.
    farArm: { upper: -t, lower: -t + 10 },
    // Legs stacked; legRel = 0 keeps them in line with the torso.
    nearLeg: { upper: t + legRel, lower: t + legRel },
    farLeg: { upper: -t - legRel, lower: -t - legRel },
  };
}
function solve(f: (t: number) => number, lo: number, hi: number): number {
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(mid) > 0) hi = mid;
    else lo = mid;
  }
  return r1((lo + hi) / 2);
}
const lowestFoot = (p: Pose) => {
  const sk = solvePose(p, { view: 'front' });
  return Math.min(sk.near.heel.y, sk.near.toe.y, sk.near.ankle.y);
};

// Start: hips resting on the floor; the legs lie along the floor, angled up to the torso at the hips.
const START_BEND = -24;
const start = pose(solve((t) => -lowestFoot(pose(t, START_BEND)), -89, -40), START_BEND);
// Finish: hips lifted, body straight from head to feet, bottom foot on the floor.
const finish = pose(solve((t) => -lowestFoot(pose(t, 0)), -89, -50), 0);

export const sidePlank: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: 60, y: 0 }, length: 212 }],
  motionChecked: false,
  labels: { start: 'On forearm', finish: 'Hips up' },
  depth: 0,
  motion: 'hips',
};
export default sidePlank;
