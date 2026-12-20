import { STANDING, type PoseSet } from '@reprhythm/contracts';

export default {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: { ...STANDING, nearArm: { upper: 5, lower: 5 } },
  finish: { ...STANDING, torso: -20, nearArm: { upper: 3, lower: 3 } },
  props: [{ type: 'dumbbell', attach: 'near_hand' }],
  motionChecked: false,
  labels: { start: 'Stand tall', finish: 'Bend sideways' },
  depth: 0,
  motion: 'auto',
} satisfies PoseSet;
