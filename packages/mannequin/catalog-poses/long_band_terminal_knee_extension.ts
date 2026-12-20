import { STANDING, type PoseSet } from '@reprhythm/contracts';
import { reachLeg } from '../src/ik.js';

const top = { ...STANDING, farLeg: { upper: -11, lower: -11, end: 90 } };
const low = {
  ...top,
  nearLeg: { upper: 19, lower: -15, end: 90 },
};
const start = { ...low, farLeg: reachLeg(low, 'far', { x: -14, y: 6 }, 90) };
const finish = { ...top, farLeg: reachLeg(top, 'far', { x: -14, y: 6 }, 90, true) };

export default {
  schemaVersion: 1,
  view: 'side',
  facing: 'right',
  ground: 'fixed',
  start,
  finish,
  props: [
    { type: 'wall', attach: 'fixed', at: { x: 85, y: 0 } },
    { type: 'long_loop_band', attach: 'near_knee', anchor: { x: 85, y: 51 } },
  ],
  depth: 5,
  motionChecked: false,
  motion: 'knees',
  labels: { start: 'Soft knee', finish: 'Straighten' },
} satisfies PoseSet;
