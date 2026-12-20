import type { PoseSet } from '@reprhythm/contracts';
import base from './chair_sit_to_stand.js';

export default {
  ...base,
  props: [...base.props, { type: 'mini_loop_band', attach: 'knees' }],
} satisfies PoseSet;
