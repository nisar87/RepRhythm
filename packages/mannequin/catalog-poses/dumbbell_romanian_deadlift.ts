/** Dumbbell Romanian deadlift: standing, dumbbells in front of the thighs, soft knees → hips back, flat back, dumbbells at mid-shin. */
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
  nearArm: { upper: 5, lower: 5 },
  farArm: { upper: 5, lower: 5 },
};

const hingedLegs = { upper: 30, lower: -5, end: 90 };
const hingeBase: Pose = { ...top, torso: 82, head: 66, nearLeg: hingedLegs, farLeg: hingedLegs };
const arm = reachArm(hingeBase, 'near', { x: 18, y: 35 });
const bottom: Pose = { ...hingeBase, nearArm: arm, farArm: arm };

export const dumbbellRdl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: top,
  finish: bottom,
  props: [{ type: 'dumbbell', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Hinge' },
  depth: 6,
  motion: 'hips',
};
export default dumbbellRdl;
