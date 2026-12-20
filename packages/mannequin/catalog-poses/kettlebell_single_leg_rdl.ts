import type { PoseSet } from '@reprhythm/contracts';
import base from './single_leg_dumbbell_rdl.js';

export default {
  ...base,
  props: [{ type: 'kettlebell', attach: 'near_hand' }],
} satisfies PoseSet;
