/** Long-band overhead triceps extension: split stance with the band under the back foot, hands behind the head, elbows up → arms straight overhead. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

// Split stance: near (front) foot flat, far (back) foot planted behind.
const base: Pose = {
  ...STANDING,
  anchor: { joint: 'nearHeel', x: 0, y: 0 },
  torso: 3,
  head: 24,
  nearLeg: { upper: 16, lower: 0, end: 90 },
  farLeg: { upper: -15, lower: -15, end: 84 },
};

const start: Pose = {
  ...base,
  // Elbows pointing up beside the head, forearms folded down behind it.
  nearArm: { upper: 163, lower: 314 },
  farArm: { upper: 163, lower: 314 },
};
const finish: Pose = {
  ...base,
  nearArm: { upper: 170, lower: 174 },
  farArm: { upper: 170, lower: 174 },
};

const backFoot = solvePose(base).far;

export const longBandOverheadTricepsExtension: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // Band runs from the hands down to under the back foot.
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: Math.round((backFoot.heel.x + backFoot.toe.x) / 2), y: 1 } }],
  motionChecked: false,
  labels: { start: 'Elbows up', finish: 'Extend' },
  depth: 0,
  motion: 'hands',
};
export default longBandOverheadTricepsExtension;
