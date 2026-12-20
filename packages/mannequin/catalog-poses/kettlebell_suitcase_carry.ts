import type { PoseSet } from '@reprhythm/contracts';
import base from './farmers_carry.js';

export default {
  ...base,
  props: [{ type: 'kettlebell', attach: 'near_hand' }],
} satisfies PoseSet;
