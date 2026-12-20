import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_romanian_deadlift.js';

const hold = { upper: 26, lower: 164 };

export default {
  ...base,
  start: { ...base.start, nearArm: hold, farArm: hold },
  finish: { ...base.finish, torso: 64, head: 56, nearArm: hold, farArm: hold },
  props: [{ type: 'long_loop_band', attach: 'upper_back', anchor: { x: 9, y: 0 } }],
} satisfies PoseSet;
