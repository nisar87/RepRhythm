/**
 * Seated single-arm dumbbell press: same bench and start as the two-arm press, but only the near arm
 * holds a dumbbell and presses; the far hand rests on the thigh.
 */
import type { Pose, PoseSet } from '@reprhythm/contracts';
import base from './seated_dumbbell_shoulder_press.js';

const rest = { upper: 12, lower: 72 };
const one = (p: Pose): Pose => ({ ...p, farArm: rest });

export default {
  ...base,
  start: one(base.start),
  finish: one(base.finish),
  props: [
    { type: 'incline_bench', attach: 'fixed', at: { x: -8, y: 46 }, angle: 8, length: 85 },
    { type: 'dumbbell', attach: 'near_hand', angle: 90, size: 10 },
  ],
} satisfies PoseSet;
