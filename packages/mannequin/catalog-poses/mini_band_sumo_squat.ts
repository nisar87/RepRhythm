/**
 * Mini band sumo squat: wide stance, toes out, band above the knees, hands together at the chest;
 * standing → deep squat with an upright torso, knees pressed out over the toes.
 * Side view: the movement is a squat (down/up); the knees travel out to the sides, so in this view they stay
 * over the ankles with near-vertical shins and the torso stays tall (vs. the hips-back regular squat).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const chestArm = { upper: -5, lower: 135 };
const start: Pose = { ...STANDING, torso: 1, nearArm: chestArm, farArm: chestArm };

const finish: Pose = {
  ...STANDING,
  torso: 14,
  head: 6,
  nearArm: { upper: 5, lower: 130 },
  farArm: { upper: 5, lower: 130 },
  nearLeg: { upper: 82, lower: -14, end: 90 },
  farLeg: { upper: 82, lower: -14, end: 90 },
};

export const sumoSquat: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'knees' }],
  motionChecked: false,
  labels: { start: 'Wide stance', finish: 'Sit down' },
  depth: 0,
  motion: 'hips',
};
export default sumoSquat;
