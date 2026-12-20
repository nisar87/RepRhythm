import { STANDING, type PoseSet } from '@reprhythm/contracts';

export default {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: { ...STANDING, nearArm: { upper: 9, lower: 10 }, farArm: { upper: 9, lower: 10 } },
  finish: { ...STANDING, nearArm: { upper: 9, lower: 153 }, farArm: { upper: 9, lower: 153 } },
  props: [
    { type: 'long_loop_band', attach: 'near_hand', anchor: { x: -3, y: 1 } },
    { type: 'long_loop_band', attach: 'far_hand', anchor: { x: 15, y: 1 } },
  ],
  labels: { start: 'Palms in', finish: 'Thumbs up' },
  motionChecked: false,
  depth: 0,
  motion: 'hands',
} satisfies PoseSet;
