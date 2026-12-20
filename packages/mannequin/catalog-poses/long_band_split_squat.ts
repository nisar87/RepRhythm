import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_split_squat.js';

const hold = { upper: 14, lower: 159 };

export default {
  ...base,
  start: { ...base.start, nearArm: hold, farArm: hold },
  finish: { ...base.finish, nearArm: hold, farArm: hold },
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: 9, y: 0 } }],
} satisfies PoseSet;
