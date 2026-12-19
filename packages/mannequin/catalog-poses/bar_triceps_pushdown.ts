/** Straight-bar (or V-bar) triceps pushdown: standing at a high cable, elbows tucked, forearms about parallel to the floor → arms straight, bar at the front of the thighs. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

// High pulley in front of the body.
const STACK_X = 52;
const STACK_H = 205;
const PULLEY = { x: STACK_X - 18, y: STACK_H - 6 }; // pulley on the front of the tower, above the hands

const base: Pose = {
  ...STANDING,
  torso: 8,
  head: 10,
  nearLeg: { upper: 4, lower: 0, end: 90 },
  farLeg: { upper: 4, lower: 0, end: 90 },
};

export const barPushdown: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: { ...base, nearArm: { upper: 4, lower: 82 }, farArm: { upper: 4, lower: 82 } },
  finish: { ...base, nearArm: { upper: 4, lower: 6 }, farArm: { upper: 4, lower: 6 } },
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: STACK_X, y: 0 }, height: STACK_H },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
    { type: 'machine_handle', attach: 'hands' },
  ],
  motionChecked: false,
  labels: { start: 'Elbows bent', finish: 'Push down' },
  depth: 0,
  motion: 'hands',
};
export default barPushdown;
