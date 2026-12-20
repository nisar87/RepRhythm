import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_step_up.js';

const hold = { upper: 10, lower: 152 };

export default {
  ...base,
  props: base.props.map((prop) => prop.type === 'dumbbell' ? { ...prop, type: 'kettlebell', attach: 'hands' } : prop),
  start: { ...base.start, nearArm: hold, farArm: hold },
  finish: { ...base.finish, nearArm: hold, farArm: hold },
} satisfies PoseSet;
