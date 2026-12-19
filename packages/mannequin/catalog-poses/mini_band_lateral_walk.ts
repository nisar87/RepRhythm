/** Mini band lateral walk (front view): quarter squat, band above the knees, hands on hips → one foot stepped out sideways, band stretched. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

/** Hands on hips, elbows out (front view: abduction angles). */
const handOnHip = { upper: 42, lower: -40 };

/** Quarter squat seen from the front: knees bent and tracking slightly out over the feet. */
const start: Pose = {
  ...STANDING,
  anchor: { joint: 'farHeel', x: 0, y: 0 },
  torso: 0,
  nearArm: handOnHip,
  farArm: handOnHip,
  nearLeg: { upper: 9, lower: -3 },
  farLeg: { upper: 9, lower: -3 },
};

const finish: Pose = {
  ...start,
  // Trailing (far) foot stays put; the near foot steps out wide.
  // Both feet on the floor: equal vertical reach (44·cos thigh + 44·cos shin).
  nearLeg: { upper: 26, lower: 18 },
  farLeg: { upper: 22, lower: 22 },
};

export const lateralWalk: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'knees' }],
  motionChecked: false,
  labels: { start: 'Quarter squat', finish: 'Step sideways' },
  depth: 0,
  motion: 'feet',
};
export default lateralWalk;
