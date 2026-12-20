import type { PoseSet } from '@reprhythm/contracts';
import squat from './bodyweight_squat.js';

const hold = { upper: 14, lower: 159 };

export default {
  ...squat,
  start: { ...squat.start, nearArm: hold, farArm: hold },
  finish: { ...squat.finish, nearArm: hold, farArm: hold },
  props: [{ type: 'long_loop_band', attach: 'hands', anchor: { x: 10, y: 0 } }],
  labels: { start: 'Stand on band', finish: 'Squat' },
} satisfies PoseSet;
