/** Dumbbell step-up: near foot flat on a knee-high box, far foot on the floor, dumbbells at the sides → standing tall on the box, far foot beside it. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const BOX_TOP = 45;
const BOX_X = 18;
const ON_BOX = { joint: 'nearHeel', x: 0, y: BOX_TOP } as const;
const arms = { upper: 2, lower: 2 };

const startBase: Pose = {
  ...STANDING,
  anchor: ON_BOX,
  torso: 18,
  head: 8,
  nearArm: arms,
  farArm: arms,
  nearLeg: { upper: 88, lower: -18, end: 90 },
};
const floorLeg = reachLeg(startBase, 'far', { x: -30, y: 12.5 }, 70);
const start: Pose = { ...startBase, farLeg: floorLeg };

const finish: Pose = { ...STANDING, anchor: ON_BOX, torso: 0, head: 0, nearArm: arms, farArm: arms };

export const stepUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'box', attach: 'fixed', at: { x: BOX_X, y: BOX_TOP }, length: 44 },
    { type: 'dumbbell', attach: 'hands' },
  ],
  motionChecked: false,
  labels: { start: 'Foot on box', finish: 'Step up' },
  depth: 6,
  motion: 'hips',
};
export default stepUp;
