/**
 * Starter batch 2 (catalog merge from codex/exercise-catalog, cb5f7e0).
 *
 * BATCH    records to approve on staging (new drafts reviewed here).
 * REVISED  records already approved in batch 1 whose content the catalog pass
 *          changed without a version bump. They are re-reviewed: the repo
 *          record becomes version + 1, and staging gets the same content as a
 *          new version that is then approved, so the approval names the
 *          content it covers.
 * EDITS    content fixes made during this review (new version, like batch 1).
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-2.mjs).
 */
const replaceIn = (field, from, to) => (e) => {
  const ins = { ...e.instructions };
  const list = ins[field].map((s) => (s === from ? to : s));
  if (!list.includes(to)) throw new Error(`${e.id}: "${from}" not found in ${field}`);
  return { ...e, instructions: { ...ins, [field]: list } };
};

export const REVISED = [
  'cable_pull_through', 'cable_standing_hip_abduction', 'dumbbell_romanian_deadlift', 'flat_dumbbell_press', 'incline_dumbbell_press',
  'incline_dumbbell_row', 'leg_extension', 'lying_leg_curl', 'one_arm_dumbbell_row', 'pallof_press', 'pull_up',
  'seated_dumbbell_shoulder_press', 'seated_leg_curl', 'bodyweight_calf_raise', 'bodyweight_step_up', 'incline_push_up',
  'mini_band_glute_bridge', 'push_up',
];

export const BATCH = [
  ...REVISED,
  // Home, mini loop bands: hamstring curls (after the priority regression fix), a side-delt option,
  // an easier push-up now that incline_push_up needs a bench, an unloaded squat, and conditioning.
  'mini_band_prone_leg_curl', 'mini_band_standing_leg_curl', 'mini_band_lateral_raise', 'wall_push_up', 'bodyweight_squat',
  'low_impact_cardio_circuit', 'step_jack',
];

export const EDITS = {
  mini_band_prone_leg_curl: replaceIn(
    'setup',
    'Lie face down and set the loop from the supporting foot to the working ankle. Check the band or cable and the connection before moving.',
    'Lie face down with a light mini loop around both ankles. Check the band for nicks or tears before you start.',
  ),
};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
const SUBS = 'Only substitution edges to draft records were added; they stay hidden until those records are approved.';
const HOME = 'Settings now include home for people with dumbbells and a bench at home; equipment unchanged.';
export const NOTES = {
  cable_pull_through: `${CHECKED} ${SUBS}`,
  cable_standing_hip_abduction: `${CHECKED} Now needs an ankle cuff, which the movement requires; picture shows the cuff.`,
  dumbbell_romanian_deadlift: `${CHECKED} ${HOME} ${SUBS}`,
  flat_dumbbell_press: `${CHECKED} ${HOME}`,
  incline_dumbbell_press: `${CHECKED} ${HOME}`,
  incline_dumbbell_row: `${CHECKED} ${HOME}`,
  leg_extension: `${CHECKED} ${SUBS}`,
  lying_leg_curl: `${CHECKED} ${SUBS}`,
  one_arm_dumbbell_row: `${CHECKED} ${HOME} ${SUBS}`,
  pallof_press: `${CHECKED} ${SUBS}`,
  pull_up: `${CHECKED} Home allowed with a pull-up bar. ${SUBS}`,
  seated_dumbbell_shoulder_press: `${CHECKED} ${HOME}`,
  seated_leg_curl: `${CHECKED} ${SUBS}`,
  bodyweight_calf_raise: `${CHECKED} Now level ground with no equipment (step version removed so the record needs nothing); picture matches.`,
  bodyweight_step_up: `${CHECKED} ${SUBS}`,
  incline_push_up: `${CHECKED} Narrowed to a flat bench so setup and picture match one surface. Wall Push-Up (approved in this batch) covers people without a bench.`,
  mini_band_glute_bridge: `${CHECKED} ${SUBS}`,
  push_up: `${CHECKED} ${SUBS}`,
  mini_band_prone_leg_curl: `${CHECKED} Setup text was written for a cable; now says where the mini loop goes. Approved after the home hamstring-priority regression passed.`,
  mini_band_standing_leg_curl: `${CHECKED} Chair required for balance (explicit). Approved after the home hamstring-priority regression passed.`,
  mini_band_lateral_raise: `${CHECKED} Bent-arm version so a mini loop has enough stretch; light side-shoulder work for people with only mini bands.`,
  wall_push_up: `${CHECKED} Easiest push-up; replaces incline_push_up for people without a bench.`,
  bodyweight_squat: `${CHECKED} Unloaded squat; deep_knee_flexion tag present.`,
  low_impact_cardio_circuit: `${CHECKED} No jumping; effort described by the talk test.`,
  step_jack: `${CHECKED} No jumping; also usable as a warm-up.`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
