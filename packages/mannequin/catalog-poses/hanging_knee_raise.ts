/** Hanging knee raise: dead hang from a pull-up bar → knees raised to chest height, pelvis curled up. */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANGING } from '@reprhythm/contracts';

const BAR_Y = 225;

const start: Pose = { ...HANGING, anchor: { joint: 'nearGrip', x: 0, y: BAR_Y } };

const finish: Pose = {
  ...HANGING,
  anchor: { joint: 'nearGrip', x: 0, y: BAR_Y },
  torso: -12,
  nearArm: { upper: 176, lower: 178 },
  farArm: { upper: 176, lower: 178 },
  nearLeg: { upper: 128, lower: 18, end: 85 },
  farLeg: { upper: 128, lower: 18, end: 85 },
};

export const hangingKneeRaise: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [{ type: 'pullup_bar', attach: 'fixed', at: { x: 0, y: BAR_Y } }],
  motionChecked: false,
  labels: { start: 'Hang', finish: 'Knees up' },
  depth: 4,
  motion: 'knees',
};
export default hangingKneeRaise;
