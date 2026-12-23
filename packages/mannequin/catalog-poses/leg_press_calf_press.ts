/** Calf press on the leg press: legs held straight on the 45° sled; only the ankles move (toes back → pointed). */
import type { PoseSet } from '@reprhythm/contracts';
import base from './leg_press.js';

const straight = base.start.nearLeg;
const legAt = (dEnd: number) => ({ ...straight, end: (straight.end ?? 0) + dEnd });
export default {
  ...base,
  start: { ...base.start, nearLeg: legAt(20), farLeg: legAt(20) },
  finish: { ...base.start, nearLeg: legAt(-35), farLeg: legAt(-35) },
  labels: { start: 'Toes back', finish: 'Ankles pointed' },
  motion: 'feet',
} satisfies PoseSet;
