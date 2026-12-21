/**
 * Starter batch 6: supported machine chest presses. Pilot testing found that a pain report on a
 * dumbbell press left only Push-Up: every approved bench press was a free-weight or floor option,
 * and the pain report blocks the whole dumbbell-press group. These give a seated, fixed-path press
 * with a back pad, easy to stop safely.
 *
 * BATCH  records to approve on staging (repo content unchanged, version 1).
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-6.mjs).
 */
export const REVISED = [];

export const BATCH = ['machine_chest_press', 'machine_incline_chest_press'];

export const EDITS = {};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
export const NOTES = {
  machine_chest_press: `${CHECKED} Seated with a back pad and a fixed path; no bracing, breath-hold or floor tags needed (exhale-on-the-press cue present). Seat height cue lines handles up with mid-chest.`,
  machine_incline_chest_press: `${CHECKED} Seated incline machine press, upper-chest emphasis; same supported setup as the flat machine, so no demand tags. Shares the machine-press similarity group.`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
