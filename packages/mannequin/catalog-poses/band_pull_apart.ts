/**
 * Band pull-apart: standing, arms straight forward at shoulder height holding a band
 * → arms spread wide to the sides at shoulder height, band across the chest.
 * Side view: at the finish the arms point out to the sides (toward/away from the
 * viewer), drawn as `projected` arms swept back at shoulder height.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const start: Pose = {
  ...STANDING,
  nearArm: { upper: 88, lower: 89 },
  farArm: { upper: 84, lower: 85 },
};
const finish: Pose = {
  ...STANDING,
  nearArm: { upper: -86, lower: -87, projected: true },
  farArm: { upper: -80, lower: -81, projected: true },
};

export const bandPullApart: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // The band is held in both hands. A long band's free end must be a fixed point, and here both ends
  // move, so the band is marked as a loop around the hands.
  props: [{ type: 'mini_loop_band', attach: 'hands' }],
  motionChecked: false,
  labels: { start: 'Arms forward', finish: 'Pull apart' },
  depth: 0,
  motion: 'hands',
};
export default bandPullApart;
