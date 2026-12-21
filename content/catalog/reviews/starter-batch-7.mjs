/**
 * Starter batch 7: options for the pain-swap catalog gaps found after batch 6. A pain report blocks
 * the exercise's whole similarity group, so some setups had no sound replacement left:
 * - home, bands only: push-up pain blocked every push-up → Standing Long-Band Chest Press;
 * - home, dumbbells and no bench: push-up pain left nothing → Dumbbell Floor Press;
 * - gym without a shoulder press machine: seated dumbbell press pain left no overhead press →
 *   Half-Kneeling Single-Arm Cable Shoulder Press;
 * - free-weight gym: bodyweight squat pain left one option → Low-Cable Squat, Low-Cable Chair Squat.
 *
 * New records (drafted for this batch, version 1): long_band_chest_press, dumbbell_floor_press,
 * half_kneeling_cable_shoulder_press. Used by apply-review.mjs (BATCH_FILE=starter-batch-7.mjs).
 */
export const REVISED = [];

export const BATCH = ['long_band_chest_press', 'dumbbell_floor_press', 'half_kneeling_cable_shoulder_press', 'cable_goblet_squat', 'cable_chair_squat'];

export const EDITS = {};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
const NEW = 'New record drafted for this batch; picture drawn and checked.';
export const NOTES = {
  long_band_chest_press: `${NEW} Standing, no anchor, no floor work, so no demand tags. Own similarity group: a push-up pain report does not block it.`,
  dumbbell_floor_press: `${NEW} Upper arms stop on the floor, a reduced-range press; lying_supine and floor_transition present. Needs dumbbells only, no bench.`,
  half_kneeling_cable_shoulder_press: `${NEW} One arm at a time from a low pulley; overhead_loading, kneeling and spinal_axial_loading (as on the seated dumbbell presses).`,
  cable_goblet_squat: `${CHECKED} Two-hand handle at the chest, deep knee and hip flexion tags present.`,
  cable_chair_squat: `${CHECKED} Squat to a stable seat that limits depth; needs a chair that cannot move.`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
