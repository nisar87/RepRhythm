import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_split_squat.js';

const hold = { upper: 10, lower: 151 };

export default {
  ...base,
  start: { ...base.start, nearArm: hold, farArm: hold },
  finish: { ...base.finish, nearArm: hold, farArm: hold },
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 115, y: 0 }, height: 132 },
    { type: 'cable', attach: 'hands', anchor: { x: 100, y: 14 } },
  ],
} satisfies PoseSet;
