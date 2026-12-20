import type { PoseSet } from '@reprhythm/contracts';
import base from './bent_over_dumbbell_row.js';

export default {
  ...base,
  depth: 13,
  props: [
    { type: 'kettlebell', attach: 'far_hand', size: 9 },
    { type: 'kettlebell', attach: 'near_hand', size: 9 },
  ],
} satisfies PoseSet;
