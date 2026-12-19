/** Long-band lateral raise (front view): standing on the band, arms by the sides with soft elbows → arms raised out to the sides to shoulder height. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const base: Pose = { ...STANDING, anchor: { joint: 'nearHeel', x: 0, y: 0 } };

const start: Pose = {
  ...base,
  // Arms by the sides holding the band ends, elbows softly bent.
  nearArm: { upper: 7, lower: 13 },
  farArm: { upper: 7, lower: 13 },
};
const finish: Pose = {
  ...base,
  // Raised to shoulder height (not above), elbows still soft.
  nearArm: { upper: 86, lower: 92 },
  farArm: { upper: 86, lower: 92 },
};

export const longBandLateralRaise: PoseSet = {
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
  labels: { start: 'Arms down', finish: 'Raise' },
  depth: 0,
  motion: 'hands',
};
export default longBandLateralRaise;
