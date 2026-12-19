import type { PoseSet } from '@reprhythm/contracts';
import { backSquat } from './back-squat.js';
import { gluteBridge } from './glute-bridge.js';
import { legExtension } from './leg-extension.js';

export const SAMPLES: Record<string, PoseSet> = {
  'back-squat': backSquat,
  'leg-extension': legExtension,
  'glute-bridge': gluteBridge,
};
