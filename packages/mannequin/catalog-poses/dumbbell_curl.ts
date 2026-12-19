/** Alternating dumbbell curl: both arms straight at the sides → one dumbbell curled to the shoulder, the other arm still straight. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const down = { upper: 0, lower: 3 };

const start: Pose = { ...STANDING, nearArm: down, farArm: { upper: -3, lower: 0 } };
const finish: Pose = { ...STANDING, nearArm: { upper: 8, lower: 140 }, farArm: { upper: -3, lower: 0 } };

export const dumbbellCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'dumbbell', attach: 'near_hand' },
    { type: 'dumbbell', attach: 'far_hand' },
  ],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Curl one' },
  depth: 6,
  motion: 'hands',
};
export default dumbbellCurl;
