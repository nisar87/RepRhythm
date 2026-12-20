import type { PoseSet } from '@reprhythm/contracts';
import pullUp from './pull_up.js';

// The side view shows the movement path. The label communicates grip orientation.
export default {
  ...pullUp,
  labels: { start: 'Underhand hang', finish: 'Chin over bar' },
} satisfies PoseSet;
