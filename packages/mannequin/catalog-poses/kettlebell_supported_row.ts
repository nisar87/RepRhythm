import type { PoseSet } from '@reprhythm/contracts';
import base from './one_arm_dumbbell_row.js';

export default {
  ...base,
  props: base.props.map((prop) => prop.type === 'dumbbell' ? { ...prop, type: 'kettlebell', attach: 'near_hand' } : prop),
} satisfies PoseSet;
