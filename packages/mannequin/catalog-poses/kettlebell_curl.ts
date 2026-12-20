import type { PoseSet } from '@reprhythm/contracts';
import base from './long_band_curl.js';

export default {
  ...base,
  props: [{ type: 'kettlebell', attach: 'hands' }],
  labels: { start: 'Bell down', finish: 'Curl both arms' },
} satisfies PoseSet;
