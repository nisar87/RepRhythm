/** Barbell Romanian deadlift: standing tall, bar at the thighs, soft knees → hips pushed back, back flat, bar at mid-shin close to the legs. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const softLegs = { upper: 6, lower: -3, end: 90 };
const top: Pose = {
  ...STANDING,
  torso: 0,
  head: 0,
  nearLeg: softLegs,
  farLeg: softLegs,
  nearArm: { upper: 4, lower: 4 },
  farArm: { upper: 4, lower: 4 },
};

const hingedLegs = { upper: 30, lower: -5, end: 90 };
const hingeBase: Pose = { ...top, torso: 82, head: 66, nearLeg: hingedLegs, farLeg: hingedLegs };
const arm = reachArm(hingeBase, 'near', { x: 19, y: 34 });
const bottom: Pose = { ...hingeBase, nearArm: arm, farArm: arm };

export const barbellRdl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: top,
  finish: bottom,
  props: [{ type: 'barbell', attach: 'hands', size: 15 }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Hinge' },
  depth: 0,
  motion: 'hips',
};
export default barbellRdl;
