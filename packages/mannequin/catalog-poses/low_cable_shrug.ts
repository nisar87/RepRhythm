import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_shrug.js';

export default {
  ...base,
  view: 'side',
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 82, y: 0 }, height: 120 },
    { type: 'cable', attach: 'hands', anchor: { x: 69, y: 12 } },
  ],
} satisfies PoseSet;
