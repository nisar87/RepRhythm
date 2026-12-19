/** Bodyweight squat: standing with hands together at the chest → thighs about parallel, arms reaching forward for balance. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const standing: Pose = { ...STANDING, torso: 2 };
// Hands clasped in front of the chest.
const chestArm = { upper: -5, lower: 135 };
const start: Pose = { ...standing, nearArm: chestArm, farArm: chestArm };

const finish: Pose = {
  ...STANDING,
  torso: 38,
  head: 22,
  nearArm: { upper: 82, lower: 86 },
  farArm: { upper: 82, lower: 86 },
  nearLeg: { upper: 84, lower: -32, end: 90 },
  farLeg: { upper: 84, lower: -32, end: 90 },
};

export const bodyweightSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Squat' },
  depth: 0,
  motion: 'hips',
};
export default bodyweightSquat;
