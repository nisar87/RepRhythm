/**
 * Single-arm cable lateral raise (front view): standing side-on to a low pulley (on the viewer's left), the far
 * hand holds the handle in front of the hips with the cable crossing the body, the near hand holds the frame
 * → working arm raised out to the side at shoulder height, torso upright.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const STACK_X = -62;
const PULLEY = { x: STACK_X + 12, y: 14 };

const base: Pose = {
  ...STANDING,
  nearLeg: { upper: 4, lower: 4, end: 90 },
  farLeg: { upper: 4, lower: 4, end: 90 },
  // Free hand on the machine frame.
  nearArm: { upper: 36, lower: 40 },
};

export const cableLateralRaise: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: { ...base, farArm: { upper: 0, lower: -12 } },
  finish: { ...base, farArm: { upper: 86, lower: 92 } },
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: STACK_X, y: 0 }, height: 140 },
    { type: 'cable', attach: 'far_hand', anchor: PULLEY },
  ],
  motionChecked: false,
  labels: { start: 'Hand at hip', finish: 'Raise' },
  depth: 0,
  motion: 'hands',
};
export default cableLateralRaise;
