/**
 * Pallof press: standing side-on to a chest-height cable, handle at the chest → arms pressed straight out.
 * Side view with the stack on the far side of the body: the cable runs from behind the torso to the hands.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';
import { solvePose } from '../src/kinematics.js';

const base: Pose = {
  ...STANDING,
  torso: 0,
  nearLeg: { upper: 8, lower: 0, end: 90 },
  farLeg: { upper: 8, lower: 0, end: 90 },
};
const sh = solvePose(base).shoulder;
const PULLEY = { x: sh.x - 6, y: sh.y - 30 };

function build(reach: number): Pose {
  const arm = reachArm(base, 'near', { x: sh.x + reach, y: sh.y - 20 });
  return { ...base, nearArm: arm, farArm: arm };
}

export const pallofPress: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build(20),
  finish: build(58),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: PULLEY.x, y: 0 }, height: PULLEY.y + 6 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Hold', finish: 'Press out' },
  depth: 0,
  motion: 'hands',
};
export default pallofPress;
