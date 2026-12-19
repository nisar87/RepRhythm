/**
 * Cable glute kickback: facing a low cable station, hands on the frame, slight forward lean;
 * working (near) leg from under the hip → kicked back and up.
 * Cable from the low pulley of the stack to a cuff on the working ankle (near_ankle).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { reachArm } from '../src/ik.js';

const HANDLE = { x: 52, y: 104 };
const STACK_X = 72;

function build(nearLeg: Pose['nearLeg']): Pose {
  const p: Pose = {
    ...STANDING,
    anchor: { joint: 'farHeel', x: 0, y: 0 },
    torso: 22,
    head: 10,
    farLeg: { upper: 6, lower: -2, end: 90 },
    nearLeg,
  };
  const arm = reachArm(p, 'near', HANDLE);
  return { ...p, nearArm: arm, farArm: arm };
}

export const cableGluteKickback: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: build({ upper: 14, lower: -2, end: 92 }),
  finish: build({ upper: -34, lower: -58, end: 20 }),
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: STACK_X, y: 0 }, height: 150 },
    { type: 'cable', attach: 'near_ankle', anchor: { x: STACK_X - 8, y: 8 } },
    { type: 'machine_handle', attach: 'fixed', at: HANDLE },
  ],
  motionChecked: false,
  labels: { start: 'Foot under hip', finish: 'Kick back' },
  depth: 6,
  motion: 'feet',
};
export default cableGluteKickback;
