/**
 * Starter batch 1: a reviewed set that covers a balanced gym week (2–6 days,
 * every level) and a beginner home week with mini loop bands, every priority
 * choice, and one approved swap for each prescribed exercise where the catalog
 * has one. Chosen by packages/planning/scripts/starter-batch.ts.
 *
 * `edits` are the content fixes made during review (applied to the record,
 * which then becomes a new version); `notes` record what was checked and why
 * second-check flags were dismissed. Used by scripts/apply-review.mjs.
 */
const tags = (...add) => (e) => ({ ...e, demandTags: [...new Set([...e.demandTags, ...add])] });
const both = (...fs) => (e) => fs.reduce((x, f) => f(x), e);
const replaceIn = (field, from, to) => (e) => {
  const ins = { ...e.instructions };
  const list = ins[field].map((s) => (s === from ? to : s));
  if (!list.includes(to)) throw new Error(`${e.id}: "${from}" not found in ${field}`);
  return { ...e, instructions: { ...ins, [field]: list } };
};
const DUP = 'Duplicate flag dismissed: it names an imported record, which is never prescribed; this hand-written record is the canonical one.';

export const BATCH = [
  'ab_wheel_rollout', 'barbell_back_squat', 'barbell_bench_press', 'barbell_deadlift', 'barbell_hip_thrust', 'barbell_romanian_deadlift',
  'bird_dog', 'bodyweight_bulgarian_split_squat', 'bodyweight_calf_raise', 'bodyweight_reverse_lunge', 'bodyweight_single_leg_rdl',
  'bodyweight_split_squat', 'bodyweight_step_up', 'cable_curl', 'cable_fly', 'cable_lateral_raise', 'cable_pull_through',
  'cable_standing_hip_abduction', 'close_grip_lat_pulldown', 'close_grip_push_up', 'dead_bug', 'dumbbell_bulgarian_split_squat',
  'dumbbell_curl', 'dumbbell_hammer_curl', 'dumbbell_lateral_raise', 'dumbbell_reverse_lunge', 'dumbbell_romanian_deadlift', 'face_pull',
  'flat_dumbbell_press', 'front_plank', 'goblet_squat', 'incline_dumbbell_press', 'incline_dumbbell_row', 'incline_plank', 'incline_push_up',
  'leg_extension', 'leg_press', 'lying_leg_curl', 'machine_assisted_pull_up', 'machine_chest_supported_row', 'machine_hack_squat',
  'machine_hip_abduction', 'machine_hip_thrust', 'machine_lateral_raise', 'machine_rear_delt_fly', 'machine_seated_calf_raise',
  'machine_shoulder_press', 'machine_standing_calf_raise', 'mini_band_glute_bridge', 'mini_band_hip_thrust', 'mini_band_lateral_walk',
  'one_arm_dumbbell_row', 'overhead_cable_triceps_extension', 'pallof_press', 'pike_push_up', 'prone_t_raise', 'prone_y_raise', 'pull_up',
  'push_up', 'rope_triceps_pushdown', 'seated_cable_row', 'seated_dumbbell_shoulder_press', 'seated_leg_curl', 'single_leg_glute_bridge',
  'smith_machine_hip_thrust', 'trap_bar_deadlift', 'wide_grip_lat_pulldown',
];

export const EDITS = {
  ab_wheel_rollout: tags('heavy_bracing'),
  barbell_bench_press: both(tags('heavy_bracing'), (e) => ({ ...e, equipment: [['barbell'], ['bench_press_station', 'squat_rack'], ['bench_press_station', 'flat_bench', 'adjustable_bench']] })),
  barbell_deadlift: tags('deep_hip_flexion'),
  barbell_hip_thrust: tags('heavy_bracing'),
  barbell_romanian_deadlift: both(tags('spinal_axial_loading'), (e) => ({ ...e, equipment: [['barbell']] })),
  bodyweight_reverse_lunge: both(tags('deep_knee_flexion'), replaceIn('cues', 'Most of your weight stays on the front heel.', 'Most of your weight stays over the whole front foot.')),
  bodyweight_split_squat: tags('deep_knee_flexion'),
  bodyweight_step_up: (e) => ({ ...e, description: 'Step up onto a stair, step or sturdy chair and stand tall on one leg. Glute and quad work, one leg at a time.' }),
  close_grip_lat_pulldown: (e) => ({ ...e, equipment: [['lat_pulldown']] }),
  dumbbell_reverse_lunge: both(tags('deep_knee_flexion', 'grip_intensive'), replaceIn('cues', 'Keep most of your weight in the front heel.', 'Keep most of your weight over the whole front foot.')),
  dumbbell_romanian_deadlift: tags('grip_intensive'),
  front_plank: tags('lying_prone'),
  incline_dumbbell_press: tags('lying_supine'),
  incline_plank: both((e) => ({ ...e, equipment: [['flat_bench', 'chair', 'step_or_box']] }), replaceIn('cues', 'Lower the surface over time to progress.', 'Keep one straight line from head to heels.')),
  incline_push_up: replaceIn('cues', 'Lower your chest to the edge, elbows about 45 degrees out.', 'Lower your chest toward the surface, elbows about 45 degrees out.'),
  leg_press: tags('heavy_bracing'),
  machine_hack_squat: tags('heavy_bracing'),
  machine_shoulder_press: both(tags('spinal_axial_loading'), replaceIn('mistakes', 'Seat too high, so the start is above shoulder height.', 'Seat set too low, so the handles start above your shoulders.')),
  mini_band_lateral_walk: both((e) => ({ ...e, aliases: e.aliases.filter((a) => a !== 'Crab walk') }), replaceIn('cues', 'Count one step each way as a rep; walk both directions equally.', 'One rep is one step out and the trailing foot back; do the same number each way.')),
  overhead_cable_triceps_extension: tags('overhead_loading'),
  pull_up: (e) => ({ ...e, aliases: e.aliases.filter((a) => a !== 'Chin-up (underhand variant)') }),
  seated_dumbbell_shoulder_press: tags('spinal_axial_loading'),
  smith_machine_hip_thrust: tags('heavy_bracing'),
  wide_grip_lat_pulldown: both(
    (e) => ({ ...e, equipment: [['lat_pulldown']] }),
    replaceIn('setup', 'Grip the bar a little wider than shoulder-width, palms facing away.', 'Grip the bar about one and a half times shoulder-width, palms facing away.'),
    replaceIn('mistakes', 'Shrugging at the top of the pull.', 'Shoulders hiking up toward the ears as you pull.'),
  ),
};

const CHECKED = 'Checked targets, equipment, level, roles, demand tags, setup, cues, mistakes and pictures.';
export const NOTES = {
  ab_wheel_rollout: `${CHECKED} Added heavy_bracing. Home setting not added (minor; scope).`,
  barbell_bench_press: `${CHECKED} Added heavy_bracing; a squat rack now also needs a bench. ${DUP}`,
  barbell_deadlift: `${CHECKED} Added deep_hip_flexion. Gym-only kept.`,
  barbell_hip_thrust: `${CHECKED} Added heavy_bracing. ${DUP}`,
  barbell_romanian_deadlift: `${CHECKED} Added spinal_axial_loading; rack no longer required. ${DUP}`,
  bodyweight_reverse_lunge: `${CHECKED} Added deep_knee_flexion; foot cue matches the dumbbell version.`,
  bodyweight_split_squat: `${CHECKED} Added deep_knee_flexion for consistency with other split squats. ${DUP}`,
  bodyweight_step_up: `${CHECKED} Removed the unsupported "little knee stress" claim.`,
  cable_lateral_raise: `${CHECKED} ${DUP}`,
  close_grip_lat_pulldown: `${CHECKED} Needs a pulldown machine (thigh pad). Cable attachments are implied by the station. ${DUP}`,
  close_grip_push_up: `${CHECKED} Floor and wrist tags already present; misleading alias already removed. ${DUP}`,
  dead_bug: `${CHECKED} ${DUP}`,
  dumbbell_hammer_curl: `${CHECKED} Forearm mapping kept (taxonomy has no brachialis). ${DUP}`,
  dumbbell_reverse_lunge: `${CHECKED} Added deep_knee_flexion and grip_intensive; foot cue clarified. ${DUP}`,
  dumbbell_romanian_deadlift: `${CHECKED} Added grip_intensive. Soft-knee RDL is distinct from stiff-leg.`,
  face_pull: `${CHECKED} Rope implied by the cable station (no attachment ids). ${DUP}`,
  front_plank: `${CHECKED} Added lying_prone (setup starts face down). Kneeling is optional, not required. ${DUP}`,
  goblet_squat: `${CHECKED} Home setting not added (minor; scope). ${DUP}`,
  incline_dumbbell_press: `${CHECKED} Added lying_supine. Targets kept.`,
  incline_plank: `${CHECKED} Wall option removed (does not fit the setup); progression line replaced with a form cue.`,
  incline_push_up: `${CHECKED} Cue now fits every surface option. ${DUP}`,
  leg_extension: `${CHECKED} ${DUP}`,
  leg_press: `${CHECKED} Added heavy_bracing. Reclined seat is not lying supine. ${DUP}`,
  lying_leg_curl: `${CHECKED} ${DUP}`,
  machine_hack_squat: `${CHECKED} Added heavy_bracing. ${DUP}`,
  machine_hip_abduction: `${CHECKED} Third cue kept (useful). ${DUP}`,
  machine_rear_delt_fly: `${CHECKED} ${DUP}`,
  machine_shoulder_press: `${CHECKED} Fixed the reversed seat-height mistake; added spinal_axial_loading to match the dumbbell press.`,
  mini_band_glute_bridge: `${CHECKED} Mat optional. ${DUP}`,
  mini_band_hip_thrust: `${CHECKED} Sofa is covered by the chair option in the setup text; anchor role intended for home plans.`,
  mini_band_lateral_walk: `${CHECKED} Removed "Crab walk" alias; rep counting made clear.`,
  one_arm_dumbbell_row: `${CHECKED} ${DUP}`,
  overhead_cable_triceps_extension: `${CHECKED} Added overhead_loading. ${DUP}`,
  pallof_press: `${CHECKED} Handle implied by the cable station. ${DUP}`,
  prone_t_raise: `${CHECKED} No second check on record; content reviewed directly.`,
  prone_y_raise: `${CHECKED} No second check on record; content reviewed directly.`,
  pull_up: `${CHECKED} Removed the chin-up alias (different grip). ${DUP}`,
  push_up: `${CHECKED} ${DUP}`,
  rope_triceps_pushdown: `${CHECKED} Rope implied by the cable station. ${DUP}`,
  seated_dumbbell_shoulder_press: `${CHECKED} Added spinal_axial_loading.`,
  seated_leg_curl: `${CHECKED} ${DUP}`,
  smith_machine_hip_thrust: `${CHECKED} Added heavy_bracing. Bar pad optional.`,
  trap_bar_deadlift: `${CHECKED} ${DUP}`,
  wide_grip_lat_pulldown: `${CHECKED} Grip width now matches the name; needs a pulldown machine; shrug mistake clarified. ${DUP}`,
};
export const noteFor = (id) => NOTES[id] ?? `${CHECKED} No issues.`;
