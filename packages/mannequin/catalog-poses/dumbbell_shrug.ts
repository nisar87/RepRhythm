import { STANDING, type PoseSet } from '@reprhythm/contracts';

export default {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: STANDING,
  finish: { ...STANDING, shoulderLift: 8 },
  props: [{ type: 'dumbbell', attach: 'near_hand' }, { type: 'dumbbell', attach: 'far_hand' }],
  motionChecked: false,
  labels: { start: 'Shoulders low', finish: 'Shoulders up' },
  depth: 0,
  motion: 'hands',
} satisfies PoseSet;
