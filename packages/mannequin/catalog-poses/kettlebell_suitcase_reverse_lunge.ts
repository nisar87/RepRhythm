import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_reverse_lunge.js';

export default {
  ...base,
  props: [{ type: 'kettlebell', attach: 'near_hand' }],
} satisfies PoseSet;
