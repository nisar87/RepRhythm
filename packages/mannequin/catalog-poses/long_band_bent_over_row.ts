/** Long-band bent-over row: standing on the band, hinged to ~45° with a flat back, arms straight down → hands pulled beside the hips, hinge unchanged. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';
import { solvePose } from '../src/kinematics.js';
import { reachArm } from '../src/ik.js';

// Hip hinge: hips back, soft knees, flat back at ~45°.
const base: Pose = {
  ...STANDING,
  torso: 48,
  head: 38,
  nearLeg: { upper: 22, lower: -4, end: 90 },
  farLeg: { upper: 22, lower: -4, end: 90 },
};
const hang = { upper: 2, lower: 2 };
const start: Pose = { ...base, nearArm: hang, farArm: hang };

// Hands pulled up to just in front of the hips, elbows driven back past the torso.
const pelvis = solvePose(base).pelvis;
const rowArm = reachArm(base, 'near', { x: pelvis.x + 25, y: pelvis.y - 4 });
const finish: Pose = { ...base, nearArm: rowArm, farArm: rowArm };

export const longBandBentOverRow: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // Band runs from the hands to under the middle of the feet.
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: 9, y: 1 } }],
  motionChecked: false,
  labels: { start: 'Arms long', finish: 'Row' },
  depth: 0,
  motion: 'hands',
};
export default longBandBentOverRow;
