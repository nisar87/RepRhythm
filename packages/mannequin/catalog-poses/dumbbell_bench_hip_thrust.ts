import type { PoseSet } from '@reprhythm/contracts';
import base from './barbell_hip_thrust.js';

export default {
  ...base,
  props: base.props.map((prop) => prop.type === 'barbell' ? { ...prop, type: 'dumbbell', angle: 90, size: 10 } : prop),
} satisfies PoseSet;
