/** Dumbbell lateral raise (front view): standing tall, dumbbells at the sides, elbows slightly bent → arms out to the sides at shoulder height. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = {
  ...STANDING,
  // Feet hip-width (front view: small abduction).
  nearLeg: { upper: 4, lower: 4, end: 90 },
  farLeg: { upper: 4, lower: 4, end: 90 },
};

export const dumbbellLateralRaise: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: { ...base, nearArm: { upper: 8, lower: 14 }, farArm: { upper: 8, lower: 14 } },
  finish: { ...base, nearArm: { upper: 86, lower: 92 }, farArm: { upper: 86, lower: 92 } },
  props: [
    { type: 'dumbbell', attach: 'near_hand', angle: 0, size: 9 },
    { type: 'dumbbell', attach: 'far_hand', angle: 0, size: 9 },
  ],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Raise' },
  depth: 0,
  motion: 'hands',
};
export default dumbbellLateralRaise;
