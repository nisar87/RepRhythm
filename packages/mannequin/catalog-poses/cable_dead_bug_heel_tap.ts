import type { PoseSet } from '@reprhythm/contracts';
import base from './cable_dead_bug_hold.js';


export default {
  ...base,
  finish: { ...base.finish, farLeg: { upper: 134, lower: 40, end: 124 } },
  labels: { start: 'Knees up', finish: 'Tap heel' },
} satisfies PoseSet;
