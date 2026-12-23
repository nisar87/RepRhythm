/**
 * Starter batch 13: seven exercises found missing while an assistant built a person's plan (D-46):
 * a Smith row, an EZ-bar reverse curl, dumbbell and barbell wrist curls, a dumbbell reverse wrist curl,
 * a single-leg press and an incline dumbbell curl. Drafted in src/batch13-records.py; independent
 * coach/physio review of targets, roles, equipment, demand tags, similarity group, swaps, cues and
 * picture against their approved siblings in catalog-r352.
 *
 * Review edits (made in the repo before approval):
 * - smith_machine_bent_over_row: set the safety stops; the "too far back" mistake (long lever on the back).
 * - ez_bar_reverse_curl, dumbbell_reverse_wrist_curl: one pain group (forearm_extensor): both load the
 *   extensor tendon at the outer elbow.
 * - dumbbell_wrist_curl, dumbbell_reverse_wrist_curl: 2 kg steps like every other dumbbell record.
 * - dumbbell_reverse_wrist_curl: tagged wrist_extension_load (not grip); a home swap (hammer curl).
 * - barbell_wrist_curl: an EZ bar works too.
 * - single_leg_press: the leg press's bracing and breath-hold tags (pressure comes from effort, not total
 *   load), safety-handle steps, breathing cue, and a drawing with the resting leg off the platform.
 * - incline_dumbbell_curl: sit more upright if the front of the shoulder aches.
 * Approved: all seven. Rejected: none.
 */
export const REVISED = [];

export const BATCH = [
  'smith_machine_bent_over_row',
  'ez_bar_reverse_curl',
  'dumbbell_wrist_curl',
  'barbell_wrist_curl',
  'dumbbell_reverse_wrist_curl',
  'single_leg_press',
  'incline_dumbbell_curl',
];

export const EDITS = {};
export const noteFor = () => 'Batch 13: independent coach/physio review; edits applied in the repo before approval.';
