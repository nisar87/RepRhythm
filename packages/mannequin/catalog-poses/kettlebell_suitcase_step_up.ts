import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_step_up.js';

export default {
  ...base,
  props: base.props.map((prop) => prop.type === 'dumbbell' ? { ...prop, type: 'kettlebell', attach: 'near_hand' } : prop),
} satisfies PoseSet;
