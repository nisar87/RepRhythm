/**
 * Straight-arm cable pulldown: standing a step back from a high pulley, hips slightly hinged, arms
 * nearly straight holding the bar at head height → bar swept down to the front of the thighs,
 * torso angle unchanged.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const PULLEY = { x: 118, y: 204 };

const hinge: Pose = {
  ...STANDING,
  torso: 24,
  head: 14,
  nearLeg: { upper: 4, lower: -6, end: 90 },
  farLeg: { upper: 4, lower: -6, end: 90 },
};

const start: Pose = { ...hinge, nearArm: { upper: 116, lower: 124 }, farArm: { upper: 116, lower: 124 } };
const finish: Pose = { ...hinge, nearArm: { upper: -8, lower: -4 }, farArm: { upper: -8, lower: -4 } };

export const straightArmPulldown: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 118, y: 0 }, height: 210 },
    { type: 'cable', attach: 'hands', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Arms up', finish: 'Sweep down' },
  depth: 0,
  motion: 'hands',
};
export default straightArmPulldown;
