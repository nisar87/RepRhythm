import type { PoseSet } from '@reprhythm/contracts';
import extension from './leg_extension.js';

export default {
  ...extension,
  finish: { ...extension.finish, farLeg: extension.start.farLeg },
  props: extension.props.map((prop) => prop.type === 'machine_pad' ? { ...prop, attach: 'near_ankle' } : prop),
  labels: { start: 'Knee bent', finish: 'Extend one leg' },
  depth: 6,
} satisfies PoseSet;
