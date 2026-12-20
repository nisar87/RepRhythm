import { STANDING, type PoseSet } from '@reprhythm/contracts';

export default {
  schemaVersion: 1,
  view: 'front',
  facing: 'right',
  ground: 'fixed',
  start: {
    ...STANDING, anchor: { joint: 'farHeel', x: 30, y: 0 },
    nearLeg: { upper: 35, lower: 10, foreshorten: 0.62, foreshortenLower: 0.96 },
  },
  finish: { ...STANDING, anchor: { joint: 'nearHeel', x: -22, y: 24 } },
  props: [{ type: 'box', attach: 'fixed', at: { x: -15, y: 24 }, length: 54 }],
  motionChecked: false,
  labels: { start: 'Foot on step', finish: 'Stand on step' },
  depth: 0,
  motion: 'hips',
} satisfies PoseSet;
