/**
 * Single-leg dumbbell RDL: standing on the far leg (soft knee), near foot just off the floor, dumbbell in the
 * near hand (opposite the standing leg) → torso and free leg tip into one line nearly parallel to the floor.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const ANCHOR = { joint: 'farHeel', x: 0, y: 0 } as const;

const start: Pose = {
  ...STANDING,
  anchor: ANCHOR,
  torso: 0,
  head: 0,
  farLeg: { upper: 6, lower: -3, end: 90 },
  nearLeg: { upper: -4, lower: -28, end: 75 },
  nearArm: { upper: 4, lower: 4 },
  farArm: { upper: 4, lower: 4 },
};

const T = 80;
const finish: Pose = {
  ...STANDING,
  anchor: ANCHOR,
  torso: T,
  head: T - 12,
  farLeg: { upper: 22, lower: -4, end: 90 },
  // Free leg continues the line of the torso backward (thigh angle −T).
  nearLeg: { upper: -T, lower: -T - 2, end: 90 - T },
  nearArm: { upper: 2, lower: 2 },
  farArm: { upper: 8, lower: 8 },
};

export const singleLegRdl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'dumbbell', attach: 'near_hand' }],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Hinge' },
  depth: 6,
  motion: 'feet',
};
export default singleLegRdl;
