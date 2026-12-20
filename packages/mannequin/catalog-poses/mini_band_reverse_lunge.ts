import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_reverse_lunge.js';

export default {
  ...base,
  props: [{ type: 'mini_loop_band', attach: 'knees' }],
} satisfies PoseSet;
