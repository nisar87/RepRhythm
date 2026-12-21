/**
 * Starter batch 10: QA audit found seven dumbbell-only exercises tagged gym-only, so home users with
 * dumbbells got thin workouts. Each needs only dumbbells (the rear-delt fly also an adjustable bench,
 * which home users can list), so 'home' is added to settings. Walking lunge and farmer's carry keep
 * needs_space, which already filters them for users without room to walk.
 *
 * Revised (content changed in the repo): settings gym → gym + home.
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-10.mjs).
 */
export const REVISED = ['dumbbell_curl', 'dumbbell_hammer_curl', 'dumbbell_lateral_raise', 'dumbbell_rear_delt_fly', 'dumbbell_reverse_lunge', 'dumbbell_walking_lunge', 'farmers_carry'];

export const BATCH = [...REVISED];

export const EDITS = {};

export const NOTES = Object.fromEntries(REVISED.map((id) => [id, 'Revised: home added to settings; equipment is dumbbells only (plus a bench for the rear-delt fly), so the home kit filter still applies.']));
export const noteFor = (id) => NOTES[id] ?? 'Checked. No issues.';
