import type { PoseSet } from '@reprhythm/contracts';
import base from './bodyweight_step_up.js';

export default {
  ...base,
  props: [...base.props, { type: 'mini_loop_band', attach: 'knees' }],
} satisfies PoseSet;
