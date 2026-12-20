import type { PoseSet } from '@reprhythm/contracts';
import base from './bird_dog.js';

export default {
  ...base,
  finish: { ...base.start, nearArm: { upper: 17, lower: 166 } },
  labels: { start: 'All fours', finish: 'Touch shoulder' },
  depth: 8,
  motion: 'hands',
} satisfies PoseSet;
