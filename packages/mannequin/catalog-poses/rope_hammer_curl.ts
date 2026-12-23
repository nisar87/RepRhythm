/** Rope hammer curl: the cable curl path from a low pulley with a rope, palms facing each other. */
import type { PoseSet } from '@reprhythm/contracts';
import base from './cable_curl.js';

export default { ...base, labels: { start: 'Arms down', finish: 'Hammer curl' } } satisfies PoseSet;
