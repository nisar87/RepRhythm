/**
 * Starter batch 4: options for the three P0 coverage scenarios that failed on the approved release
 * (experienced gym, avoid heavy straining): hinge, quad isolation and overhead press.
 *
 * BATCH  drafts to approve on staging. Used by apply-review.mjs (BATCH_FILE=starter-batch-4.mjs).
 */
export const REVISED = [];
export const BATCH = ['back_extension', 'single_leg_dumbbell_rdl', 'single_leg_leg_extension', 'seated_single_arm_dumbbell_press'];
export const EDITS = {};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
export const NOTES = {
  back_extension: `${CHECKED} Bodyweight or a light plate; no heavy bracing. head_below_heart tag present, so high blood pressure still blocks it.`,
  single_leg_dumbbell_rdl: `${CHECKED} One light dumbbell (both heads drawn); balance_demanding tag present.`,
  single_leg_leg_extension: `${CHECKED} Setup tells people to check that the machine allows one leg.`,
  seated_single_arm_dumbbell_press: `${CHECKED} New record: lighter one-sided press with back support and a breathing cue; same overhead tags as the two-arm press.`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
