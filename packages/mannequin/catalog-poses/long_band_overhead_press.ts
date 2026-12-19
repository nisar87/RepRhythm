/** Long-band overhead press (front view): standing on the band, hands at shoulder height with elbows under the wrists → arms pressed straight overhead. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 } };

const start: Pose = {
  ...base,
  // Elbows down and out, forearms vertical, hands just above shoulder height.
  nearArm: { upper: 48, lower: 178 },
  farArm: { upper: 48, lower: 178 },
};
const finish: Pose = {
  ...base,
  nearArm: { upper: 168, lower: 174 },
  farArm: { upper: 168, lower: 174 },
};

export const longBandOverheadPress: PoseSet = {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // One side of the band per hand, each running down to under its foot.
  props: [
    { type: 'long_loop_band', attach: 'near_hand', anchor: { x: -3, y: 1 } },
    { type: 'long_loop_band', attach: 'far_hand', anchor: { x: 15, y: 1 } },
  ],
  motionChecked: false,
  labels: { start: 'Shoulders', finish: 'Press' },
  depth: 0,
  motion: 'hands',
};
export default longBandOverheadPress;
