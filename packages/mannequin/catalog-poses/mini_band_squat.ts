/** Mini band squat: band just above the knees, hands together at the chest; standing → thighs about parallel, knees pressing out. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const standing: Pose = { ...STANDING, torso: 2 };
// Hands clasped in front of the chest.
const chestArm = { upper: -5, lower: 135 };
const start: Pose = { ...standing, nearArm: chestArm, farArm: chestArm };

const squat: Pose = {
  ...STANDING,
  torso: 36,
  head: 18,
  nearLeg: { upper: 84, lower: -32, end: 90 },
  farLeg: { upper: 84, lower: -32, end: 90 },
};
// Hands stay together in front of the chest (chest up).
const squatArm = { upper: 32, lower: 122 };
const finish: Pose = { ...squat, nearArm: squatArm, farArm: squatArm };

export const miniBandSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'knees' }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Squat' },
  depth: 0,
  motion: 'hips',
};
export default miniBandSquat;
