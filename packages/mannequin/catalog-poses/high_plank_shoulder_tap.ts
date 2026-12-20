import type { PoseSet } from '@reprhythm/contracts';
import base from './push_up.js';

export default {
  ...base,
  finish: { ...base.start, nearArm: { upper: 17, lower: 166 } },
  labels: { start: 'High plank', finish: 'Touch shoulder' },
  depth: 8,
  motion: 'hands',
} satisfies PoseSet;
