/**
 * Cable rear delt fly: standing between pulleys at shoulder height, arms straight forward and crossed →
 * swept out to the sides in line with the body (drawn as projected arms, the catalog's convention).
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import { STANDING } from '@reprhythm/contracts';

const start: Pose = { ...STANDING, nearArm: { upper: 88, lower: 92 }, farArm: { upper: 86, lower: 90 } };
const finish: Pose = { ...STANDING, nearArm: { upper: -84, lower: -80, projected: true }, farArm: { upper: -80, lower: -76, projected: true } };

export default {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 96, y: 0 }, height: 180 },
    { type: 'cable', attach: 'hands', anchor: { x: 90, y: 146 } },
  ],
  motionChecked: false,
  labels: { start: 'Arms crossed', finish: 'Arms out' },
  depth: 0,
  motion: 'hands',
} satisfies PoseSet;
