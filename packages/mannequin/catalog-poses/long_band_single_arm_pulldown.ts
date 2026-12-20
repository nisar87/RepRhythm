/**
 * One-arm long-band overhead pulldown (front view): both hands hold the band overhead; the far hand stays
 * straight up as the fixed end while the near elbow pulls down to the side.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 }, farArm: { upper: 172, lower: 174 } };

const start: Pose = { ...base, nearArm: { upper: 165, lower: 167 } };
const finish: Pose = { ...base, nearArm: { upper: 45, lower: 150 } };

const top = solvePose(base, { view: 'front' }).far.grip;

export const longBandSingleArmPulldown: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'long_loop_band', attach: 'near_hand', anchor: { x: Math.round(top.x), y: Math.round(top.y) } }],
  motionChecked: false,
  labels: { start: 'Both arms up', finish: 'Pull one down' },
  depth: 0,
  motion: 'hands',
};
export default longBandSingleArmPulldown;
