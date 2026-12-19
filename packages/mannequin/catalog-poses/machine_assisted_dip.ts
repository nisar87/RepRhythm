/**
 * Assisted dip machine: kneeling on the assistance pad, gripping the dip handles with straight arms, torso upright
 * → elbows ~90°, body lowered with the pad, shoulders down and slightly forward.
 * The knee pad is a machine_pad under the shins with its lever to a pivot in front; the dip handle is a
 * pullup_bar at hand height; the counterweight is a weight stack behind.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const BAR = { x: 0, y: 128 };
const kneel = {
  nearLeg: { upper: 4, lower: -88, end: -40 },
  farLeg: { upper: 4, lower: -88, end: -40 },
};

const start: Pose = {
  ...STANDING,
  anchor: { joint: 'nearGrip', ...BAR },
  torso: 4,
  head: 4,
  ...kneel,
  nearArm: { upper: -2, lower: 2 },
  farArm: { upper: -2, lower: 2 },
};

const finish: Pose = {
  ...start,
  torso: 18,
  head: 16,
  nearLeg: { upper: 14, lower: -78, end: -30 },
  farLeg: { upper: 14, lower: -78, end: -30 },
  nearArm: { upper: -76, lower: 8 },
  farArm: { upper: -76, lower: 8 },
};

export const assistedDip: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -78, y: 0 }, height: 150 },
    { type: 'pullup_bar', attach: 'fixed', at: BAR },
    { type: 'machine_pad', attach: 'shins', anchor: { x: 40, y: 30 } },
  ],
  motionChecked: false,
  labels: { start: 'Arms straight', finish: 'Dip' },
  depth: 0,
  motion: 'hips',
};
export default assistedDip;
