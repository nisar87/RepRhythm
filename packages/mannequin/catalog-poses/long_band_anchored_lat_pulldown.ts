import { SEATED, type PoseSet } from '@reprhythm/contracts';

export default {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start: { ...SEATED, nearArm: { upper: 154, lower: 154 }, farArm: { upper: 154, lower: 154 } },
  finish: { ...SEATED, nearArm: { upper: -8, lower: 131 }, farArm: { upper: -8, lower: 131 } },
  props: [
    { type: 'chair', attach: 'fixed', at: { x: 0, y: 42 } },
    { type: 'wall', attach: 'fixed', at: { x: 100, y: 0 } },
    { type: 'long_loop_band', attach: 'hands', anchor: { x: 100, y: 218 } },
  ],
  labels: { start: 'Reach high', finish: 'Elbows down' },
  motionChecked: false,
  depth: 0,
  motion: 'hands',
} satisfies PoseSet;
