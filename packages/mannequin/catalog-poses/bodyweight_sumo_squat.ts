/**
 * Bodyweight sumo squat: the mini-band sumo squat without the band (side view; the wide stance is in the
 * text and alt, since the renderer cannot show a squat's knee bend from the front).
 */
import type { PoseSet } from '@reprhythm/contracts';
import banded from './mini_band_sumo_squat.js';

export default { ...banded, props: [] } satisfies PoseSet;
