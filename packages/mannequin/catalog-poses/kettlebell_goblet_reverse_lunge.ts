import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_reverse_lunge.js';

const hold = { upper: 10, lower: 152 };

export default {
  ...base,
  start: { ...base.start, nearArm: hold, farArm: hold },
  finish: { ...base.finish, nearArm: hold, farArm: hold },
  props: [{ type: 'kettlebell', attach: 'hands' }],
} satisfies PoseSet;
