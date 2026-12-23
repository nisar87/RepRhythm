/** Smith machine bent-over row: the barbell row's hinge and pull, with the bar running in the Smith frame. */
import type { PoseSet } from '@reprhythm/contracts';
import base from './bent_over_dumbbell_row.js';

export default {
  ...base,
  props: [{ type: 'rack', attach: 'fixed', at: { x: 16, y: 0 }, height: 144 }, { type: 'barbell', attach: 'hands' }],
} satisfies PoseSet;
