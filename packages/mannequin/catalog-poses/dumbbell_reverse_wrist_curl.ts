/** Seated reverse wrist curl: forearms along the thighs, palms down, a light dumbbell in each hand; hands lowered → raised back up (wrist extension). */
import type { PoseSet } from '@reprhythm/contracts';
import { wristCurlSet } from './dumbbell_wrist_curl.js';

export default wristCurlSet([{ type: 'dumbbell', attach: 'near_hand', angle: 90, size: 8 }], 45, 125, { start: 'Hands down', finish: 'Lift back' }) satisfies PoseSet;
