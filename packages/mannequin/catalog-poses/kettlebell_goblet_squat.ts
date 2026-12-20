import type { PoseSet } from '@reprhythm/contracts';
import base from './goblet_squat.js';

export default {
  ...base,
  props: [{ type: 'kettlebell', attach: 'hands' }],
} satisfies PoseSet;
