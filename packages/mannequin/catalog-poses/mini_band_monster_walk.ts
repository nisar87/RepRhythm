/**
 * Mini band monster walk (front view): quarter squat, band above the knees → one foot stepped forward-and-out
 * on a diagonal, band stretched. Front view shows the outward part of the diagonal step and the band tension;
 * the forward part of the step cannot be drawn in this view.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const handOnHip = { upper: 42, lower: -40 };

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
  // Stepping (near) leg reaches out on the diagonal with the knee pressed out; both feet on the floor.
  nearLeg: { upper: 22, lower: 6 },
  farLeg: { upper: 15, lower: 15 },
};

export const monsterWalk: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'knees' }],
  motionChecked: false,
  labels: { start: 'Quarter squat', finish: 'Diagonal step' },
  depth: 0,
  motion: 'feet',
};
export default monsterWalk;
