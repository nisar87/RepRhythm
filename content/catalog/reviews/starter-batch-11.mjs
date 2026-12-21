/**
 * Starter batch 11: QA found that a home user with dumbbells and a chair but no bench, who can't do
 * floor work, had no press at all, and the catalog had no dumbbell triceps extension anywhere.
 * - Standing Dumbbell Shoulder Press: a main overhead press needing only dumbbells; tagged for bracing
 *   and breath holding, so high blood pressure and avoid-straining users still get the seated press;
 * - Dumbbell Overhead Triceps Extension: triceps in a long stretch with one dumbbell.
 * The band overhead triceps extension moves to the same pain group as the cable and dumbbell versions
 * (it was the same movement under another group name).
 *
 * New records (version 1): standing_dumbbell_shoulder_press, dumbbell_overhead_triceps_extension.
 * Revised: long_band_overhead_triceps_extension (similarity group only).
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-11.mjs).
 */
export const REVISED = ['long_band_overhead_triceps_extension'];

export const BATCH = ['standing_dumbbell_shoulder_press', 'dumbbell_overhead_triceps_extension', 'long_band_overhead_triceps_extension'];

export const EDITS = {};

export const NOTES = {
  standing_dumbbell_shoulder_press: 'New record; independent review. Checked against the seated and barbell presses; heavy_bracing and breath_hold_risk added for the unsupported standing brace, so blood-pressure and straining limits send people to seated or machine presses. Pike push-up swap limited to secondary slots. Picture checked.',
  dumbbell_overhead_triceps_extension: 'New record; independent review. Tags, role and picture checked against the cable and band versions; a gym pushdown swap added so a pain report still leaves a non-overhead option.',
  long_band_overhead_triceps_extension: 'Revised: similarity group triceps_overhead → overhead_triceps_extension, so a pain report blocks every overhead triceps extension together.',
};
export const noteFor = (id) => NOTES[id] ?? 'Checked. No issues.';
