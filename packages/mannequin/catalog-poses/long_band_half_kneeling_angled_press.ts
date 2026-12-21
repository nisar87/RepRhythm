/**
 * Half-kneeling long-band angled press (landmine-style): near knee down with the long band pinned
 * under it, one end in the near hand; hand at the front of the shoulder → pressed up and forward
 * to about 50° above horizontal, ending in front of the head (not straight overhead).
 * The other hand rests on the front thigh.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const base: Pose = {
  anchor: { joint: 'nearKnee', x: 0, y: 7.5 },
  torso: 8,
  nearArm: { upper: 0, lower: 0 },
  farArm: { upper: 0, lower: 0 },
  // Near (back) leg kneeling, far (front) leg foot flat with the knee at ~90°.
  nearLeg: { upper: 0, lower: -90, end: -65 },
  farLeg: { upper: 90, lower: 0, end: 90 },
};
const sk = solvePose(base);
const sh = sk.shoulder;
const rad = (d: number) => (d * Math.PI) / 180;

// Free hand on top of the front thigh, near the knee.
const restArm = reachArm(base, 'far', { x: sk.far.knee.x - 8, y: sk.far.knee.y + 9 }, 'natural', true);

function press(grip: { x: number; y: number }): Pose {
  return { ...base, nearArm: reachArm(base, 'near', grip), farArm: restArm };
}

const REACH = 61;
const ELEVATION = 50; // degrees above horizontal at lockout

export const longBandHalfKneelingAngledPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: press({ x: sh.x + 14, y: sh.y - 10 }),
  finish: press({ x: sh.x + REACH * Math.cos(rad(ELEVATION)), y: sh.y + REACH * Math.sin(rad(ELEVATION)) }),
  // Band runs from the working hand down to the floor under the back knee.
  props: [{ type: 'long_loop_band', attach: 'near_hand', anchor: { x: Math.round(sk.near.knee.x), y: 1 } }],
  motionChecked: false,
  labels: { start: 'At shoulder', finish: 'Press up' },
  depth: 6,
  motion: 'hands',
};
export default longBandHalfKneelingAngledPress;
