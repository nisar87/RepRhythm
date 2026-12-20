import type { PoseSet } from '@reprhythm/contracts';
import base from './machine_assisted_pull_up.js';

export default {
  ...base,
  labels: { start: 'Underhand grip', finish: 'Pull up' },
} satisfies PoseSet;
