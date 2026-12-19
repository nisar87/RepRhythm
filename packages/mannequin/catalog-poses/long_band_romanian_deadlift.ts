/** Long-band Romanian deadlift: standing tall on a long band, hands in front of the thighs → hips pushed back, flat back, soft knees, hands near the shins. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const start: Pose = {
  ...STANDING,
  // Straight arms, hands resting in front of the thighs.
  nearArm: { upper: 10, lower: 12 },
  farArm: { upper: 10, lower: 12 },
};

const finish: Pose = {
  ...STANDING,
  torso: 70,
  head: 58,
  // Hips back with a slight knee bend; shins stay nearly vertical.
  nearLeg: { upper: 30, lower: 4, end: 90 },
  farLeg: { upper: 30, lower: 4, end: 90 },
  // Arms hang straight down, hands close to the legs at shin height.
  nearArm: { upper: -12, lower: -12 },
  farArm: { upper: -12, lower: -12 },
};

export const longBandRomanianDeadlift: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  // Loop runs from the hands down to under the middle of the feet.
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: 10, y: 1 } }],
  motionChecked: false,
  labels: { start: 'Stand tall', finish: 'Hinge' },
  depth: 0,
  motion: 'hands',
};
export default longBandRomanianDeadlift;
