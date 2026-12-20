import type { PoseSet } from '@reprhythm/contracts';
import base from './bent_over_dumbbell_row.js';

export default {
  ...base,
  props: [{ type: 'barbell', attach: 'hands' }],
} satisfies PoseSet;
