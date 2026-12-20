import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_romanian_deadlift.js';

export default {
  ...base,
  depth: 13,
  props: [
    { type: 'kettlebell', attach: 'far_hand', size: 9 },
    { type: 'kettlebell', attach: 'near_hand', size: 9 },
  ],
} satisfies PoseSet;
