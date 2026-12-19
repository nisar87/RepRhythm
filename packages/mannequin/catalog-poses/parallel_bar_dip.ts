/**
 * Parallel-bar dip: supported on straight arms, slight forward lean, knees bent, feet off the floor → lowered until
 * the elbows are ~90° and the shoulders level with the elbows, torso leaning further forward.
 * No dip-station prop exists: a pullup_bar at hand height (post + bar end) stands in for the parallel bar.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const BAR = { x: 0, y: 128 };
const legs = {
  nearLeg: { upper: 12, lower: -62, end: 10 },
  farLeg: { upper: 18, lower: -56, end: 16 },
};

const start: Pose = {
  ...STANDING,
  anchor: { joint: 'nearGrip', ...BAR },
  torso: 14,
  head: 12,
  ...legs,
  nearArm: { upper: -4, lower: 2 },
  farArm: { upper: -4, lower: 2 },
};

const finish: Pose = {
  ...start,
  torso: 30,
  head: 26,
  nearArm: { upper: -82, lower: 6 },
  farArm: { upper: -82, lower: 6 },
};

export const parallelBarDip: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'pullup_bar', attach: 'fixed', at: BAR }],
  motionChecked: false,
  labels: { start: 'Arms straight', finish: 'Dip' },
  depth: 0,
  motion: 'hips',
};
export default parallelBarDip;
