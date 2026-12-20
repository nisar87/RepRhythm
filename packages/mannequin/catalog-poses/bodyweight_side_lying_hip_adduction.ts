import type { PoseSet } from '@reprhythm/contracts';
import base from './unloaded_side_lying_hip_abduction.js';

const topLeg = { upper: 66, lower: 87 };

export default {
  ...base,
  start: { ...base.start, farLeg: topLeg },
  finish: { ...base.start, farLeg: topLeg, nearLeg: { upper: -103, lower: -103 } },
  labels: { start: 'Leg down', finish: 'Lift lower leg' },
} satisfies PoseSet;
