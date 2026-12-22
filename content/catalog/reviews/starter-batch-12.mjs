/**
 * Starter batch 12: an independent second review of eleven records first approved in batch 8 (release
 * r352, version 1): three barbell lifts in the gym file and eight band, dumbbell and kettlebell records
 * in the home file. Each was checked against its closest approved siblings: targets, roles, equipment,
 * demand tags (straining, overhead, supine, floor, grip, axial, head-down limits), similarity group,
 * setup and cues, swaps, execution, load and picture (every pose id resolves in
 * packages/mannequin/catalog-poses and passes validatePoseSet).
 *
 * Batch 8 listed its ids in double quotes, which approvedIds() in packages/planning/test/approved.ts
 * does not read (it matches single-quoted ids only), so the planner tests treated these records as
 * unapproved. Listing them here in single quotes fixes that for these eleven only.
 *
 * Approved unchanged: barbell_overhead_press, close_grip_bench_press, long_band_anchored_row,
 * long_band_incline_press.
 * Approved with edits (version 2): barbell_bent_over_row, band_pull_apart,
 * long_band_half_kneeling_pulldown, long_band_pallof_press, dumbbell_floor_glute_bridge,
 * dumbbell_bench_hip_thrust, kettlebell_floor_glute_bridge.
 * Rejected: none.
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-12.mjs).
 */
export const REVISED = [];

export const BATCH = [
  'barbell_overhead_press',
  'close_grip_bench_press',
  'barbell_bent_over_row',
  'long_band_anchored_row',
  'band_pull_apart',
  'long_band_half_kneeling_pulldown',
  'long_band_incline_press',
  'long_band_pallof_press',
  'dumbbell_floor_glute_bridge',
  'dumbbell_bench_hip_thrust',
  'kettlebell_floor_glute_bridge',
];

export const EDITS = {
  barbell_bent_over_row: (e) => {
    // A one-line setup gave no safe way to get the bar into position and no back or torso angle.
    e.instructions.setup = [
      'Deadlift the bar up from the floor, or take it from a rack set at mid-thigh height.',
      'Grip just outside shoulder-width, palms facing you.',
      'Soften the knees and hinge at the hips until your torso is about 45 degrees, back flat, bar hanging below the shoulders.',
    ];
    e.instructions.cues = [
      'Brace before each rep, then pull the bar to your lower ribs without rising out of the hinge.',
      'Breathe out as you pull; lower under control to straight arms.',
    ];
    // Supported rows first: they carry no bracing or breath-hold tags, so they stay open to straining limits.
    e.substitutions = [
      { to: 'machine_chest_supported_row', why: 'Supported row without the hinge.' },
      { to: 'seated_cable_row', why: 'Seated cable row; no hinge to hold.' },
      { to: 'one_arm_dumbbell_row', why: 'Bench-supported one-arm row.' },
      { to: 'bent_over_dumbbell_row', why: 'Same hinge and row with two dumbbells.' },
    ];
    return e;
  },
  band_pull_apart: (e) => {
    // Every listed swap was gym-only; a home user had none. Dumbbell rear-delt fly is home-capable since batch 10.
    e.substitutions = [
      { to: 'face_pull', settings: ['gym'], why: 'Gym cable rear-shoulder work.' },
      { to: 'prone_t_raise', why: 'Bodyweight upper-back raise lying face down.' },
      { to: 'machine_rear_delt_fly', settings: ['gym'], why: 'Gym rear delt machine.' },
      { to: 'dumbbell_rear_delt_fly', why: 'Chest-supported dumbbell rear delt fly.' },
    ];
    return e;
  },
  long_band_half_kneeling_pulldown: (e) => {
    // A door anchor over the top of a door is a normal high anchor (the seated band pulldown allows it).
    e.equipment = [['long_loop_band'], ['door_anchor', 'rated_anchor_point']];
    e.instructions.setup = [
      'Anchor the band high: a door anchor at the top of a closed door that opens away from you, or a rated anchor point above head height.',
      'Face the anchor, kneel on one knee with the other foot planted, and take the band in both hands with arms reaching up.',
    ];
    // The only swap was in the same similarity group, so a pain report left no listed option.
    e.substitutions = [
      { to: 'long_band_anchored_lat_pulldown', why: 'Seated option when a chair is available.' },
      { to: 'long_band_overhead_pulldown', why: 'Band pulldown with no anchor or kneeling.' },
      { to: 'wide_grip_lat_pulldown', settings: ['gym'], why: 'Gym cable lat pulldown.' },
    ];
    return e;
  },
  long_band_pallof_press: (e) => {
    // Both swaps were Pallof presses (same group), so a pain report left nothing; same core options as the cable Pallof.
    e.substitutions = [
      { to: 'pallof_press', settings: ['gym'], why: 'Cable version when a station is available.' },
      { to: 'split_stance_band_pallof', why: 'Staggered stance with the same band.' },
      { to: 'dead_bug', why: 'Floor core control without the band.' },
      { to: 'bird_dog', why: 'Hands-and-knees core control without the band.' },
      { to: 'side_plank', why: 'Side hold for the obliques.' },
    ];
    return e;
  },
  dumbbell_floor_glute_bridge: (e) => {
    // Lying down and then lifting a heavy dumbbell onto the hips is awkward; set it on the lap first.
    e.instructions.setup = [
      'Sit on the floor with the dumbbell across your lap, on a folded towel if the hips need padding.',
      'Lie back with knees bent and feet flat, and steady the dumbbell across the hips with both hands.',
    ];
    e.substitutions = [
      { to: 'bodyweight_glute_bridge', why: 'Same floor bridge without the weight.' },
      { to: 'dumbbell_bench_hip_thrust', why: 'Longer range with the upper back on a bench.' },
      { to: 'machine_hip_thrust', settings: ['gym'], why: 'Gym machine hip thrust.' },
    ];
    return e;
  },
  dumbbell_bench_hip_thrust: (e) => {
    // Pad and placement as on the kettlebell bench thrust.
    e.instructions.setup = [
      'Set the bench against a wall so it cannot slide.',
      'Sit on the floor with the upper back against the bench edge and the dumbbell across the hips on a folded towel, steadied with both hands.',
    ];
    e.substitutions = [
      { to: 'dumbbell_floor_glute_bridge', why: 'Floor option without a bench.' },
      { to: 'kettlebell_bench_hip_thrust', why: 'Same thrust with a kettlebell.' },
      { to: 'mini_band_hip_thrust', settings: ['home'], why: 'Band thrust on a chair or bench.' },
      { to: 'machine_hip_thrust', settings: ['gym'], why: 'Gym machine hip thrust.' },
    ];
    return e;
  },
  kettlebell_floor_glute_bridge: (e) => {
    // Same lift as the dumbbell floor bridge, which batch 8 set to beginner.
    e.level = 'beginner';
    // Bells used for bridges come in 4 kg steps (as the other kettlebell lower-body records).
    e.load = { ...e.load, increment: 4 };
    e.instructions.setup = [
      'Sit on the floor with the kettlebell on a folded towel across your lap.',
      'Lie back with knees bent and feet flat, and steady the bell on the hips with both hands.',
    ];
    e.substitutions = [
      { to: 'bodyweight_glute_bridge', why: 'Same floor bridge without the bell.' },
      { to: 'dumbbell_floor_glute_bridge', why: 'Same floor bridge with a dumbbell.' },
      { to: 'kettlebell_bench_hip_thrust', why: 'Longer range with the upper back on a bench.' },
    ];
    return e;
  },
};

export const NOTES = {
  barbell_overhead_press: 'Independent re-review. Standing rack press: bracing, breath-hold, overhead and axial tags present, so straining and blood-pressure limits send people to the seated or machine press; same group as the dumbbell presses. Duplicate flag names an imported record. Picture checked. No changes.',
  close_grip_bench_press: 'Independent re-review. Tags, equipment and group match the approved barbell bench press (a pain report blocks both); triceps-first targets and elbow_extension pattern as the close-grip push-up. Picture checked. No changes.',
  barbell_bent_over_row: 'Independent re-review. Tags right (bracing, breath-hold, grip). Setup now says how to get the bar into position, the grip and a 45-degree flat-back hinge; breathing cue added; supported rows listed first in swaps. Picture checked.',
  long_band_anchored_row: 'Independent re-review. Door or rated anchor required, no tags needed (standing, light), row_supported as the cable row; door-direction safety in mistakes. Picture checked. No changes.',
  band_pull_apart: 'Independent re-review. Targets, tags (none) and group with the rear delt flies fine. Added a home swap (prone T-raise); the dumbbell rear delt fly swap is no longer gym-only. Picture checked (loop drawn on the hands by design).',
  long_band_half_kneeling_pulldown: 'Independent re-review. Kneeling, floor and grip tags right. Door anchor allowed as on the seated band pulldown, with a door-direction note; swaps outside the group added so a pain report still leaves options. Picture checked.',
  long_band_incline_press: 'Independent re-review. Up-and-forward band press; overhead_loading and both push patterns right; own group with sound home and gym swaps. Picture checked. No changes.',
  long_band_pallof_press: 'Independent re-review. Targets, anchor, roles and pallof_press group right; no tags needed. Both swaps were in the same group, so dead bug, bird dog and side plank added (as the cable Pallof). Picture checked.',
  dumbbell_floor_glute_bridge: 'Independent re-review. Supine and floor tags right; hip_thrust_bridge group. Setup now loads the dumbbell from the lap with an optional pad; bench and machine thrust swaps added. Picture checked.',
  dumbbell_bench_hip_thrust: 'Independent re-review. floor_transition only, as the kettlebell bench thrust; bench braced against a wall. Setup split and a hip pad added; kettlebell, band and machine thrust swaps added. Picture checked.',
  kettlebell_floor_glute_bridge: 'Independent re-review. Tags and group right. Level beginner and 4 kg steps to match the dumbbell bridge and other kettlebell records; setup loads the bell from the lap on a towel; dumbbell and bench swaps added. Picture checked.',
};
export const noteFor = (id) => NOTES[id] ?? 'Checked. No issues.';
