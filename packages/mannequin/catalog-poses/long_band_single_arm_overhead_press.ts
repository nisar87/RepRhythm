/** One-arm long-band overhead press (front view): standing on the band, working hand at the shoulder → pressed straight overhead; the other hand rests on the hip. */
import type { PoseSet } from '@reprhythm/contracts';
import bilateral from './long_band_overhead_press.js';

const hip = { upper: 30, lower: -60 };

export default {
  ...bilateral,
  start: { ...bilateral.start, farArm: hip },
  finish: { ...bilateral.finish, farArm: hip },
  props: [{ type: 'long_loop_band', attach: 'near_hand', anchor: { x: -3, y: 1 } }],
  labels: { start: 'Shoulder', finish: 'Press one arm' },
} satisfies PoseSet;
