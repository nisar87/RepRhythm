/** Seated barbell wrist curl: the dumbbell wrist curl's position with a barbell held palms up in both hands. */
import type { PoseSet } from '@reprhythm/contracts';
import { wristCurlSet } from './dumbbell_wrist_curl.js';

export default wristCurlSet([{ type: 'barbell', attach: 'hands', size: 12 }], 35, 135, { start: 'Wrists down', finish: 'Curl up' }) satisfies PoseSet;
