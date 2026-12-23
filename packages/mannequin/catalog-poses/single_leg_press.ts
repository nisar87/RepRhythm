/** Single-leg press: the 45° leg press with one foot on the platform; the other leg rests bent, its foot on the frame. */
import type { PoseSet } from '@reprhythm/contracts';
import base from './leg_press.js';

// The resting leg: the working leg's lowered position, so it sits bent and clear of the platform.
const rest = { ...base.finish.nearLeg };
export default {
  ...base,
  start: { ...base.start, farLeg: rest },
  finish: { ...base.finish, farLeg: rest },
  labels: { start: 'One leg long', finish: 'Lower' },
} satisfies PoseSet;
