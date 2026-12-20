import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_calf_raise.js';

const hold = { upper: 15, lower: 157 };

export default {
  ...base,
  start: { ...base.start, nearArm: hold, farArm: hold },
  finish: { ...base.finish, nearArm: hold, farArm: hold },
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: 0, y: 0 } }],
} satisfies PoseSet;
