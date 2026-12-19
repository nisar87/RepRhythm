/** Long-band curl: standing on the middle of a long band, arms straight down → hands curled up to the shoulders, elbows pinned at the sides. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const start: Pose = {
  ...STANDING,
  nearArm: { upper: 2, lower: 6 },
  farArm: { upper: 2, lower: 6 },
};
const finish: Pose = {
  ...STANDING,
  nearArm: { upper: 6, lower: 150 },
  farArm: { upper: 6, lower: 150 },
};

export const longBandCurl: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // Band runs from the hands down to under the middle of the feet.
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: 8, y: 1 } }],
  motionChecked: false,
  labels: { start: 'Arms down', finish: 'Curl' },
  depth: 0,
  motion: 'hands',
};
export default longBandCurl;
