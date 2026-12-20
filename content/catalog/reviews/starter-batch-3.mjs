/**
 * Starter batch 3: mini-loop-band options for gaps found in the 2026-12-20 coverage audit.
 *
 * BATCH  new drafts to approve on staging.
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-3.mjs).
 */
export const REVISED = [];
export const BATCH = ['mini_band_external_rotation', 'mini_band_overhead_pulldown'];
export const EDITS = {};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
export const NOTES = {
  mini_band_external_rotation: `${CHECKED} Rotator-cuff work counted under rear delts, as in the imported records. Elbows stay tucked; light loop only.`,
  mini_band_overhead_pulldown: `${CHECKED} Light lat work for people with only mini loops. overhead_loading tag present. The planner uses it only when the session has no band row.`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
