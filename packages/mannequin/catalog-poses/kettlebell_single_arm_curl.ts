import type { PoseSet } from '@reprhythm/contracts';
import base from './long_band_curl.js';

export default {
  ...base,
  finish: { ...base.finish, farArm: base.start.farArm },
  props: [{ type: 'kettlebell', attach: 'near_hand' }],
  labels: { start: 'Arm down', finish: 'Curl one arm' },
  depth: 6,
} satisfies PoseSet;
