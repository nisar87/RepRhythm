/** Bodyweight single-leg RDL: standing on one soft-kneed leg → hinge until torso and free leg form a line nearly parallel to the floor. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const start: Pose = {
  ...STANDING,
  torso: 0,
  nearArm: { upper: 2, lower: 4 },
  farArm: { upper: -2, lower: 0 },
  nearLeg: { upper: 6, lower: -2, end: 90 },
  // Free foot just off the floor, slightly behind.
  farLeg: { upper: -8, lower: -40, end: 50 },
};

const finish: Pose = {
  ...STANDING,
  torso: 78,
  head: 66,
  // Arms hang straight down under the shoulders.
  nearArm: { upper: 2, lower: 2 },
  farArm: { upper: 2, lower: 2 },
  nearLeg: { upper: 16, lower: 2, end: 90 },
  // Free leg in line with the torso, toes pointing down.
  farLeg: { upper: -78, lower: -80, end: -2 },
};

export const singleLegRdl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [],
  motionChecked: false,
  labels: { start: 'Stand', finish: 'Hinge' },
  depth: 0,
  motion: 'feet',
};
export default singleLegRdl;
