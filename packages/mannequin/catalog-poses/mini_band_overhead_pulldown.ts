/**
 * Mini-band overhead pulldown (front view): arms straight overhead with a light mini loop around both
 * wrists → elbows pulled down toward the ribs in a "W", wrists pressed apart. A frontal-plane pull, so it
 * reads from the front.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 } };

const start: Pose = {
  ...base,
  nearArm: { upper: 168, lower: 170 },
  farArm: { upper: 168, lower: 170 },
};
const finish: Pose = {
  ...base,
  // Upper arms down and out, forearms pointing up and slightly out.
  nearArm: { upper: 45, lower: 165 },
  farArm: { upper: 45, lower: 165 },
};

export const miniBandOverheadPulldown: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'mini_loop_band', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Arms up', finish: 'Pull down' },
  depth: 0,
  motion: 'hands',
};
export default miniBandOverheadPulldown;
