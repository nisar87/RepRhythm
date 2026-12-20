import type { PoseSet } from '@reprhythm/contracts';
import base from './pallof_press.js';

export default {
  ...base,
  props: [
    { type: 'wall', attach: 'fixed', at: { x: -24, y: 0 } },
    { type: 'long_loop_band', attach: 'hands', anchor: { x: -24, y: 112 } },
  ],
} satisfies PoseSet;
