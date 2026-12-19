/** Conventional barbell deadlift: bar on the floor over mid-foot, hips and knees bent, back flat → standing tall, bar against the thighs. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const PLATE = 20;
const BAR_FLOOR = { x: 18, y: PLATE };

const setupBase: Pose = {
  ...STANDING,
  torso: 62,
  head: 42,
  nearLeg: { upper: 75, lower: -28, end: 90 },
  farLeg: { upper: 75, lower: -28, end: 90 },
};
const pullArm = reachArm(setupBase, 'near', BAR_FLOOR);
const start: Pose = { ...setupBase, nearArm: pullArm, farArm: pullArm };

const lockout: Pose = {
  ...STANDING,
  torso: -3,
  head: 0,
  nearArm: { upper: 6, lower: 6 },
  farArm: { upper: 6, lower: 6 },
};

export const barbellDeadlift: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish: lockout,
  props: [{ type: 'barbell', attach: 'hands', size: PLATE }],
  motionChecked: false,
  labels: { start: 'Set up', finish: 'Stand' },
  depth: 0,
  motion: 'hips',
};
export default barbellDeadlift;
