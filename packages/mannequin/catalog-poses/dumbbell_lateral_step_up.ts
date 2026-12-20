import type { PoseSet } from '@reprhythm/contracts';
import base from './lateral_step_up.js';

export default {
  ...base,
  props: [...base.props, { type: 'dumbbell', attach: 'near_hand' }, { type: 'dumbbell', attach: 'far_hand' }],
} satisfies PoseSet;
