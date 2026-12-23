/** Barbell shrug: front view, bar at arm's length → shoulders lifted. */
import type { PoseSet } from '@reprhythm/contracts';
import base from './dumbbell_shrug.js';

export default { ...base, props: [{ type: 'barbell', attach: 'hands' }] } satisfies PoseSet;
