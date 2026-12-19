/**
 * Machine-assisted pull-up: kneeling on the assistance pad, arms straight overhead on the handles →
 * pulled up with the chin at handle height; the pad (on its lever) rises with the body.
 * Approximation: the machine's handles are drawn as a pull-up bar, the knee platform as a roller pad
 * under the shins on a lever arm, with the counterweight stack behind.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { HANGING } from '@reprhythm/contracts';

const HANDLES = { x: 0, y: 215 };
const PIVOT = { x: -78, y: 80 };

const kneel: Pose = {
  ...HANGING,
  anchor: { joint: 'nearGrip', ...HANDLES },
  torso: -4,
  nearLeg: { upper: 6, lower: -88, end: -66 },
  farLeg: { upper: 6, lower: -88, end: -66 },
};

const start: Pose = kneel;

const finish: Pose = {
  ...kneel,
  anchor: { joint: 'shoulder', x: -11, y: HANDLES.y - 4 },
  torso: -10,
  head: 0,
  nearArm: { upper: 12, lower: 172, projected: true },
  farArm: { upper: 12, lower: 172, projected: true },
};

export const assistedPullUp: PoseSet = {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: -96, y: 0 }, height: 150 },
    { type: 'pullup_bar', attach: 'fixed', at: HANDLES },
    { type: 'machine_pad', attach: 'shins', anchor: PIVOT, size: 7 },
  ],
  motionChecked: false,
  labels: { start: 'Arms straight', finish: 'Pull up' },
  depth: 0,
  motion: 'hips',
};
export default assistedPullUp;
