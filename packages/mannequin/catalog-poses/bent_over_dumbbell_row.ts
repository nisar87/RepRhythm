import type { PoseSet } from '@reprhythm/contracts';
import row from './long_band_bent_over_row.js';

export default {
  ...row,
  props: [{ type: 'dumbbell', attach: 'hands' }],
  depth: 7,
} satisfies PoseSet;
