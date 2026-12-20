import type { PoseSet } from '@reprhythm/contracts';
import bilateral from './long_band_lateral_raise.js';

export default {
  ...bilateral,
  start: { ...bilateral.start, nearArm: { upper: 2, lower: -28 }, farArm: { upper: 2, lower: 2 } },
  finish: { ...bilateral.finish, farArm: { upper: 2, lower: 2 } },
  props: [{ type: 'long_loop_band', attach: 'near_hand', anchor: { x: 15, y: 1 } }],
  labels: { start: 'Across body', finish: 'Raise one arm' },
} satisfies PoseSet;
