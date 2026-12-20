/**
 * Starter batch 5: options for the P1 and P2 coverage scenarios that failed on catalog-r169
 * (home with only a mini loop, home with a long band and no anchor, home beginner with no kit and
 * no jumping, home dumbbells and bench, home pull-up bar, gym glute medius, gym core with no
 * floor work, gym beginner conditioning with no jumping, home long band with a high anchor), plus
 * Side Plank for oblique work.
 *
 * BATCH    records to approve on staging.
 * REVISED  approved records whose content changed in the repo (home added to settings); the repo
 *          record becomes version + 1 and staging gets the same content as a new version.
 * EDITS    content fixes made during this review (new version, like batch 1).
 * New records (drafted for this batch, version 1): long_band_overhead_pulldown,
 * long_band_single_arm_pulldown, long_band_single_arm_overhead_press, bodyweight_sumo_squat, knee_push_up.
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-5.mjs).
 */
const tags = (...add) => (e) => ({ ...e, demandTags: [...new Set([...e.demandTags, ...add])] });

export const REVISED = ['goblet_squat', 'dumbbell_bulgarian_split_squat'];

export const BATCH = [
  ...REVISED,
  // Home, mini loop only: glute bridge, glute medius and squat.
  'bodyweight_glute_bridge', 'mini_band_clamshell', 'mini_band_side_lying_hip_abduction', 'mini_band_monster_walk',
  'mini_band_squat', 'mini_band_sumo_squat',
  // Home, long band, no anchor.
  'long_band_push_up', 'long_band_overhead_press', 'long_band_single_arm_overhead_press', 'long_band_bent_over_row',
  'long_band_supported_one_arm_row', 'long_band_overhead_pulldown', 'long_band_single_arm_pulldown', 'long_band_romanian_deadlift',
  'long_band_good_morning', 'long_band_squat', 'long_band_curl', 'long_band_hammer_curl', 'long_band_overhead_triceps_extension',
  'long_band_lateral_raise', 'long_band_single_arm_lateral_raise',
  // Home, long band with a rated high anchor and a chair.
  'long_band_anchored_lat_pulldown',
  // Home beginner, no equipment, no jumping.
  'bodyweight_sumo_squat', 'knee_push_up',
  // Home dumbbells and bench; home pull-up bar.
  'kickstand_dumbbell_rdl', 'bent_over_dumbbell_row', 'chin_up',
  // Gym: core with no floor work, beginner conditioning with no jumping.
  'machine_ab_crunch', 'treadmill_incline_walk', 'stationary_bike_steady', 'elliptical_steady',
  // Oblique work (coverage gap decision for core rotation).
  'side_plank',
];

export const EDITS = {
  mini_band_squat: tags('deep_hip_flexion'),
  mini_band_sumo_squat: tags('deep_knee_flexion'),
  long_band_romanian_deadlift: (e) => ({ ...e, aliases: e.aliases.filter((a) => a !== 'Band good morning (hands version)') }),
  long_band_good_morning: (e) => ({ ...e, instructions: { ...e.instructions, mistakes: ['Rounding the back to reach lower.', 'Letting the band ride up onto the neck.'] } }),
};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
const LB = 'Needs only a long band under the feet: no anchor.';
const NEW = 'New record drafted for this batch; picture drawn and checked.';
export const NOTES = {
  goblet_squat: `${CHECKED} Home added to settings for people with dumbbells at home; content otherwise unchanged.`,
  dumbbell_bulgarian_split_squat: `${CHECKED} Home added to settings (dumbbells plus a flat or adjustable bench); content otherwise unchanged.`,
  bodyweight_glute_bridge: `${CHECKED} Standard supine bridge (glutes, hamstrings secondary); lying_supine and floor_transition present, so no-floor limits block it.`,
  mini_band_clamshell: `${CHECKED} Side-lying clamshell, an established glute medius exercise; hips stacked cue present. floor_transition present.`,
  mini_band_side_lying_hip_abduction: `${CHECKED} Side-lying abduction, among the highest glute medius activation in EMG studies; toes-forward cue avoids hip-flexor takeover.`,
  mini_band_monster_walk: `${CHECKED} Banded walk on diagonals in a quarter squat; glute medius and glutes. needs_space present; no floor work.`,
  mini_band_squat: `${CHECKED} deep_hip_flexion added: a squat to parallel flexes the hip deeply, as on the goblet and long-band squats.`,
  mini_band_sumo_squat: `${CHECKED} deep_knee_flexion added: a wide squat to near-parallel still bends the knee deeply.`,
  long_band_push_up: `${CHECKED} Band across the upper back, ends pinned under the hands; intermediate. floor_transition and wrist_extension_load present.`,
  long_band_overhead_press: `${CHECKED} ${LB} overhead_loading present; ribs-down cue against arching.`,
  long_band_single_arm_overhead_press: `${NEW} ${LB} One arm at a time; overhead_loading present; cue against leaning away.`,
  long_band_bent_over_row: `${CHECKED} ${LB} Light band load in a 45-degree hinge, so no heavy-bracing tag.`,
  long_band_supported_one_arm_row: `${CHECKED} ${LB} Free hand on the thigh supports the hinge.`,
  long_band_overhead_pulldown: `${NEW} ${LB} Pull-apart pulldown finishing in front of the head (not behind the neck); overhead_loading present.`,
  long_band_single_arm_pulldown: `${NEW} ${LB} The top hand holds the band still as the anchor; overhead_loading present.`,
  long_band_romanian_deadlift: `${CHECKED} ${LB} Removed the alias "Band good morning (hands version)": a good morning is a separate exercise.`,
  long_band_good_morning: `${CHECKED} ${LB} Mistakes added (rounding, band on the neck). Bracing tags kept as drafted: the load sits on the upper back.`,
  long_band_squat: `${CHECKED} ${LB} Band front squat; deep knee and hip flexion tags present.`,
  long_band_curl: `${CHECKED} ${LB} Elbows-pinned cue present.`,
  long_band_hammer_curl: `${CHECKED} ${LB} Neutral grip; biceps with forearms secondary.`,
  long_band_overhead_triceps_extension: `${CHECKED} ${LB} Band under the back foot, as drawn. overhead_loading present.`,
  long_band_lateral_raise: `${CHECKED} ${LB} Raise stops at shoulder height.`,
  long_band_single_arm_lateral_raise: `${CHECKED} ${LB} Band under the opposite foot gives a longer range for one arm.`,
  long_band_anchored_lat_pulldown: `${CHECKED} Needs a rated high anchor and a chair; setup tells people to check both.`,
  bodyweight_sumo_squat: `${NEW} No equipment; wide-stance squat with deep knee and hip flexion tags. No jumping.`,
  knee_push_up: `${NEW} No equipment; standard easier push-up. kneeling, floor_transition and wrist_extension_load present.`,
  kickstand_dumbbell_rdl: `${CHECKED} Staggered-stance RDL, intermediate. Bracing tags kept as drafted (conservative).`,
  bent_over_dumbbell_row: `${CHECKED} Unsupported hinge held through the set, so heavy_bracing and breath_hold_risk stay; supported rows are the swaps.`,
  chin_up: `${CHECKED} Underhand grip; breath_hold_risk kept as drafted (conservative), grip_intensive present.`,
  machine_ab_crunch: `${CHECKED} Seated, no kneeling or floor work; exhale-on-the-crunch cue present.`,
  treadmill_incline_walk: `${CHECKED} Walking only: no jumping or impact tag needed. Safety-key cue present.`,
  stationary_bike_steady: `${CHECKED} Seated and low impact; saddle height cue present.`,
  elliptical_steady: `${CHECKED} Low impact; feet stay on the pedals.`,
  side_plank: `${CHECKED} Obliques; floor_transition present. Easier bent-knee option in setup.`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
