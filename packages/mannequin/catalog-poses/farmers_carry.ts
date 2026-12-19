/** Farmer's carry: standing tall with a heavy dumbbell in each hand → mid-stride walking, dumbbells still at the sides. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const start: Pose = {
  ...STANDING,
  torso: 0,
  nearArm: { upper: 2, lower: 2 },
  farArm: { upper: 2, lower: 2 },
};

const finish: Pose = {
  ...STANDING,
  torso: 2,
  nearArm: { upper: -4, lower: -2 },
  farArm: { upper: 6, lower: 8 },
  nearLeg: { upper: 20, lower: 8, end: 105 },
  farLeg: { upper: -14, lower: -30, end: 55 },
};

export const farmersCarry: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'auto',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'hands', angle: 90, size: 13 }],
  motionChecked: false,
  labels: { start: 'Stand tall', finish: 'Walk' },
  depth: 6,
  motion: 'feet',
};
export default farmersCarry;
