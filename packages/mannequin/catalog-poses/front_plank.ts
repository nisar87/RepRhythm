/** Front plank: lying face down propped on the forearms → body lifted onto forearms and toes in one straight line. */
import type { Limb2, Pose, PoseSet } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const r1 = (n: number) => Math.round(n * 10) / 10;
/** Elbow on the floor (upper-arm half-thickness above y = 0); stays put. */
const ELBOW = { x: 0, y: 5.5 };
/** Upper arm vertical (elbow under the shoulder), forearm flat on the floor pointing forward. */
const ARM: Limb2 = { upper: 0, lower: 90, end: 90 };

function pose(t: number, leg: Limb2): Pose {
  return { anchor: { joint: 'nearElbow', ...ELBOW }, torso: t, head: t + 3, nearArm: ARM, farArm: ARM, nearLeg: leg, farLeg: leg };
}
/** Bisection on the torso angle so that f(pose) hits 0 (f increasing in t). */
function solveT(make: (t: number) => Pose, f: (p: Pose) => number): number {
  let lo = 40;
  let hi = 90;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (f(make(mid)) > 0) hi = mid;
    else lo = mid;
  }
  return r1((lo + hi) / 2);
}

// Start: hips and legs resting on the floor, chest propped up on the forearms.
const lying = (t: number) => pose(t, { upper: -90, lower: -90, end: -40 });
const start = lying(solveT(lying, (p) => solvePose(p).pelvis.y - 11.5));

// Finish: straight line shoulders → hips → heels, up on the toes.
const straight = (t: number) => pose(t, { upper: -t, lower: -t, end: -t + 115 });
const finish = straight(solveT(straight, (p) => solvePose(p).near.toe.y));

export const frontPlank: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: -60, y: 0 }, length: 190 }],
  motionChecked: false,
  labels: { start: 'On forearms', finish: 'Hold' },
  depth: 0,
  motion: 'hips',
};
export default frontPlank;
