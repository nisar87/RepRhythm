import type { PoseSet } from '@reprhythm/contracts';
import base from './goblet_squat.js';

export default {
  ...base,
  props: [
    { type: 'weight_stack', attach: 'fixed', at: { x: 112, y: 0 }, height: 132 },
    { type: 'cable', attach: 'hands', anchor: { x: 98, y: 14 } },
  ],
} satisfies PoseSet;
