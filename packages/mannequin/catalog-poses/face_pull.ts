/**
 * Cable face pull: standing tall facing a cable set at forehead height, arms straight forward on the
 * rope → rope pulled to the face, hands beside the ears, elbows high and drawn back.
 * The finish arm is projected: elbows go out to the sides at shoulder height, which in side view shows
 * as the elbow level with and behind the shoulder and the hand up by the ear.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';

const PULLEY = { x: 98, y: 160 };

const stand: Pose = {
  ...STANDING,
  torso: -2,
};
const sk = solvePose(stand);
const reach = { upper: 98, lower: 102 };
const ear = { x: sk.head.x + 4, y: sk.head.y - 2 };
const pullUpper = -80;
const elbow = { x: sk.shoulder.x + 30 * Math.sin((pullUpper * Math.PI) / 180), y: sk.shoulder.y - 30 * Math.cos((pullUpper * Math.PI) / 180) };
const pullLower = Math.round((Math.atan2(ear.x - elbow.x, -(ear.y - elbow.y)) * 180) / Math.PI);
const pull = { upper: pullUpper, lower: pullLower, projected: true };

const start: Pose = { ...stand, nearArm: reach, farArm: reach };
const finish: Pose = { ...stand, nearArm: pull, farArm: pull };

export const facePull: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 112, y: 0 }, height: 180 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Pull to face' },
  depth: 0,
  motion: 'hands',
};
export default facePull;
