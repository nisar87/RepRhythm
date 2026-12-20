import type { PoseSet } from '@reprhythm/contracts';
import base from './cable_standing_hip_abduction.js';

export default {
  ...base,
  start: { ...base.start, nearLeg: { upper: 0, lower: 0 } },
  props: [{ type: 'chair', attach: 'fixed', at: { x: 69, y: 52 } }],
  labels: { start: 'Legs together', finish: 'Lift out' },
} satisfies PoseSet;
