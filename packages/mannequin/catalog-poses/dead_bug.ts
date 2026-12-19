/** Dead bug: on the back, arms to the ceiling, hips and knees at 90° → one arm reaches overhead and the opposite leg extends just above the floor. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { LYING_SUPINE } from '@reprhythm/contracts';

const UP = { upper: 180, lower: 180 };
const TABLETOP = { upper: 180, lower: 90, end: 170 };

const start: Pose = {
  ...LYING_SUPINE,
  anchor: { joint: 'shoulder', x: 0, y: 11 },
  nearArm: UP,
  farArm: { upper: 177, lower: 177 },
  nearLeg: TABLETOP,
  farLeg: { upper: 176, lower: 86, end: 166 },
};

const finish: Pose = {
  ...start,
  // Near arm lowered overhead, hovering just above the floor behind the head.
  nearArm: { upper: 263, lower: 263 },
  // Opposite (far) leg straightened, heel just above the floor.
  farLeg: { upper: 95, lower: 95, end: 165 },
};

export const deadBug: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mat', attach: 'fixed', at: { x: 36, y: 0 }, length: 212 }],
  motionChecked: false,
  labels: { start: 'Tabletop', finish: 'Reach' },
  depth: 8,
  motion: 'none',
};
export default deadBug;
