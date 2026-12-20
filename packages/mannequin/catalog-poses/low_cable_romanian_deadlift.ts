import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_romanian_deadlift.js';

export default {
  ...base,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 120, y: 0 }, height: 132 },
    { type: 'cable', attach: 'hands', anchor: { x: 105, y: 14 } },
  ],
} satisfies PoseSet;
