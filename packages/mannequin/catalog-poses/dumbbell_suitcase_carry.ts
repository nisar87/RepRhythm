import type { PoseSet } from '@reprhythm/contracts';
import base from './farmers_carry.js';

export default {
  ...base,
  props: [{ type: 'dumbbell', attach: 'near_hand', angle: 90, size: 13 }],
} satisfies PoseSet;
