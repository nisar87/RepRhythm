/** Split-stance long-band incline press: band under the back foot, one side in each hand; hands at chest height → pressed up and forward at about 45°. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

// Split stance: front (near) foot flat with a soft knee, back (far) foot planted behind.
const base: Pose = {
  ...STANDING,
  anchor: { joint: 'nearHeel', x: 0, y: 0 },
  torso: 4,
  nearLeg: { upper: 14, lower: -6, end: 90 },
  farLeg: { upper: -30, lower: -40, end: 60 },
};
const sk = solvePose(base);
const sh = sk.shoulder;
const rad = (d: number) => (d * Math.PI) / 180;

function press(grip: { x: number; y: number }): Pose {
  const arm = reachArm(base, 'near', grip);
  return { ...base, nearArm: arm, farArm: arm };
}

// Hands start in front of the upper chest; finish along a ~45° line up and forward from the shoulder.
const REACH = 62.5;
const backFoot = sk.far;

export const longBandInclinePress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: press({ x: sh.x + 18, y: sh.y - 12 }),
  finish: press({ x: sh.x + REACH * Math.sin(rad(45)), y: sh.y + REACH * Math.cos(rad(45)) }),
  // Band runs from the hands down to under the back foot.
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: Math.round((backFoot.heel.x + backFoot.toe.x) / 2), y: 1 } }],
  motionChecked: false,
  labels: { start: 'Hands at chest', finish: 'Press up' },
  depth: 8,
  motion: 'hands',
};
export default longBandInclinePress;
