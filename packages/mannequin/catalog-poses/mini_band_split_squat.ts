import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_split_squat.js';

export default {
  ...base,
  props: [{ type: 'mini_loop_band', attach: 'knees' }],
} satisfies PoseSet;
