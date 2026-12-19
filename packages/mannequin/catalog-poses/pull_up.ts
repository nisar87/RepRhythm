/** Pull-up: dead hang with straight arms → chin over the bar, elbows down beside the ribs. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANGING } from '@reprhythm/contracts';

const BAR = { x: 0, y: 225 };

const start: Pose = { ...HANGING, anchor: { joint: 'nearGrip', ...BAR } };

// Top: shoulders just under the bar, slight lean back so the chin clears it in front of the face.
// The grip is wider than the shoulders, so in side view the elbow sits under the shoulder and the
// forearm runs straight up to the bar (projected arm).
const top: Pose = {
  ...HANGING,
  anchor: { joint: 'shoulder', x: -11, y: BAR.y - 4 },
  torso: -10,
  head: 2,
  nearLeg: { upper: 8, lower: 2, end: 60 },
  farLeg: { upper: 8, lower: 2, end: 60 },
};
const arm = { upper: 12, lower: 172, projected: true };
const finish: Pose = { ...top, nearArm: arm, farArm: arm };

export const pullUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'pullup_bar', attach: 'fixed', at: BAR }],
  motionChecked: false,
  labels: { start: 'Hang', finish: 'Pull up' },
  depth: 0,
  motion: 'hips',
};
export default pullUp;
