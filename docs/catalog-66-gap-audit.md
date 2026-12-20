# Audit of the 66 remaining thin combinations

Baseline commit `a863e2c`. Counts are for present catalog records, independent of staging approval. A record can cover several combinations. New exercise records remain drafts and do not become prescribable by appearing in this audit.

This round adds **36** illustrated draft records. **29** of the original 66 combinations now have two or more records. **10** gained content but are still below two. **27** remain open without a new record.

## Changes that affect eligibility or rendering

- Add ankle cuffs as an explicit equipment selection. It is not automatically selected by the full gym or home preset. Cable and long-band exercises requiring a cuff check for it, and band variants also require a rated anchor. The current approved cable hip-abduction ID requires re-review for its updated equipment expression.
- Add bounded shoulder elevation to the pose renderer so shrug illustrations can lift the shoulders and load without tilting the torso or moving the head or feet. Older poses continue to render without the new optional field.
- Keep the existing mini-band sumo squat muscle classification. Promoting quads to primary changed the constrained home plan and made a coverage-preservation regression fail. The catalog uses separate chair and step variants instead.

| Pattern | Target | Equipment | Before | After | Candidate IDs | Disposition |
|---|---|---|---:|---:|---|---|
| squat | quads | mini_band | 1 | 2 | `mini_band_chair_squat` | Two or more records available for review. |
| squat | glutes | long_band | 1 | 2 | `long_band_chair_squat` | Two or more records available for review. |
| step_up | quads | mini_band | 0 | 2 | `mini_band_step_up`, `mini_band_lateral_step_up` | Two or more records available for review. |
| step_up | glutes | mini_band | 0 | 2 | `mini_band_step_up`, `mini_band_lateral_step_up` | Two or more records available for review. |
| hip_extension | hamstrings | mini_band | 0 | 0 | — | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | mini_band | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_extension | hamstrings | long_band | 0 | 0 | — | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | long_band | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_abduction | glute_med | long_band | 0 | 1 | `long_band_standing_hip_abduction` | First cuff option added or reviewed. Source a mechanically distinct cuff variant for this setup. |
| hip_adduction | adductors | long_band | 1 | 2 | `long_band_standing_hip_adduction` | Two or more records available for review. |
| knee_flexion | hamstrings | mini_band | 0 | 0 | — | Verify a stable mini-loop setup, distinct training intent and readable motion. |
| knee_flexion | hamstrings | long_band | 1 | 2 | `long_band_standing_leg_curl` | Two or more records available for review. |
| knee_extension | quads | long_band | 0 | 1 | `long_band_seated_knee_extension` | First cuff option added or reviewed. Source a mechanically distinct cuff variant for this setup. |
| calf_raise | calves | long_band | 1 | 1 | `fedb_calf_raises_with_bands` | Review existing entries and add a mechanically distinct variant where the equipment supports it. |
| vertical_pull | lats | long_band | 1 | 2 | `long_band_half_kneeling_pulldown` | Two or more records available for review. |
| rear_delt | rear_delts | mini_band | 0 | 0 | — | Verify a stable mini-loop setup, distinct training intent and readable motion. |
| shoulder_rotation | rear_delts | mini_band | 0 | 0 | — | Verify a stable mini-loop setup, distinct training intent and readable motion. |
| scapular | traps | mini_band | 0 | 0 | — | Verify a stable mini-loop setup, distinct training intent and readable motion. |
| core_anti_extension | abs | long_band | 0 | 1 | `band_dead_bug_hold` | Verify anchor direction, movement classification and an independent alternative. |
| core_rotation | obliques | long_band | 0 | 0 | — | Needs a view that teaches torso rotation without depicting a side bend. |
| core_anti_rotation | obliques | long_band | 1 | 2 | `split_stance_band_pallof` | Two or more records available for review. |
| core_anti_rotation | abs | long_band | 1 | 2 | `split_stance_band_pallof` | Two or more records available for review. |
| squat | quads | cable | 1 | 1 | `cable_goblet_squat` | Review existing entries and add a mechanically distinct variant where the equipment supports it. |
| squat | glutes | cable | 1 | 1 | `cable_goblet_squat` | Review existing entries and add a mechanically distinct variant where the equipment supports it. |
| hinge | hamstrings | cable | 1 | 2 | `low_cable_romanian_deadlift` | Two or more records available for review. |
| hinge | glutes | cable | 1 | 2 | `low_cable_romanian_deadlift` | Two or more records available for review. |
| lunge | glutes | barbell | 0 | 1 | `barbell_reverse_lunge` | Review exact rack or platform setup, load transfer and balance before adding a distinct variant. |
| lunge | quads | cable | 1 | 2 | `cable_split_squat` | Two or more records available for review. |
| lunge | glutes | cable | 1 | 2 | `cable_split_squat` | Two or more records available for review. |
| step_up | quads | barbell | 1 | 2 | `barbell_forward_step_up` | Two or more records available for review. |
| step_up | glutes | barbell | 0 | 1 | `barbell_forward_step_up` | Review exact rack or platform setup, load transfer and balance before adding a distinct variant. |
| step_up | glutes | dumbbell | 1 | 2 | `dumbbell_lateral_step_up` | Two or more records available for review. |
| step_up | quads | bodyweight | 1 | 2 | `lateral_step_up` | Two or more records available for review. |
| hip_extension | hamstrings | barbell | 0 | 0 | — | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | barbell | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_extension | glutes | dumbbell | 1 | 2 | `dumbbell_bench_hip_thrust` | Two or more records available for review. |
| hip_extension | hamstrings | dumbbell | 0 | 0 | — | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | dumbbell | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_extension | glutes | kettlebell | 0 | 0 | — | Review existing entries and add a mechanically distinct variant where the equipment supports it. |
| hip_extension | hamstrings | kettlebell | 0 | 0 | — | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | kettlebell | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_extension | hamstrings | cable | 1 | 1 | `cable_pull_through` | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | cable | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_extension | hamstrings | machine | 0 | 0 | — | Review which hamstring work is primary. Do not inflate the count using secondary work. |
| hip_extension | lower_back | machine | 0 | 0 | — | Target definition: review hip motion and lumbar demand separately. |
| hip_abduction | glute_med | cable | 1 | 1 | `cable_standing_hip_abduction` | First cuff option added or reviewed. Source a mechanically distinct cuff variant for this setup. |
| hip_abduction | glute_med | bodyweight | 1 | 2 | `standing_bodyweight_hip_abduction` | Two or more records available for review. |
| hip_adduction | adductors | cable | 1 | 2 | `low_cable_standing_hip_adduction` | Two or more records available for review. |
| hip_adduction | adductors | bodyweight | 0 | 1 | `bodyweight_side_lying_hip_adduction` | Review existing entries and add a mechanically distinct variant where the equipment supports it. |
| knee_flexion | hamstrings | cable | 0 | 1 | `low_cable_standing_leg_curl` | First cuff option added or reviewed. Source a mechanically distinct cuff variant for this setup. |
| knee_flexion | hamstrings | dumbbell | 0 | 0 | — | Requires a demonstrably secure load. Do not substitute a loose dumbbell held between the feet. |
| knee_extension | quads | cable | 0 | 1 | `low_cable_seated_knee_extension` | First cuff option added or reviewed. Source a mechanically distinct cuff variant for this setup. |
| knee_extension | quads | bodyweight | 0 | 1 | `seated_unloaded_knee_extension` | Review existing entries and add a mechanically distinct variant where the equipment supports it. |
| horizontal_pull | lats | barbell | 1 | 2 | `barbell_bent_over_row` | Two or more records available for review. |
| horizontal_pull | lats | bodyweight | 0 | 0 | — | Requires a rated bar or suspension anchor. Keep the equipment-free pulling limit visible. |
| vertical_pull | lats | machine | 1 | 2 | `machine_assisted_chin_up` | Two or more records available for review. |
| elbow_flexion | biceps | kettlebell | 0 | 2 | `kettlebell_curl`, `kettlebell_single_arm_curl` | Two or more records available for review. |
| shoulder_raise | side_delts | machine | 1 | 2 | `machine_single_arm_lateral_raise` | Two or more records available for review. |
| scapular | traps | dumbbell | 1 | 2 | `dumbbell_shrug` | Two or more records available for review. |
| scapular | traps | cable | 1 | 2 | `low_cable_shrug` | Two or more records available for review. |
| core_anti_extension | abs | cable | 0 | 1 | `cable_dead_bug_hold` | Verify anchor direction, movement classification and an independent alternative. |
| core_rotation | obliques | bodyweight | 1 | 1 | `fedb_russian_twist` | Needs a view that teaches torso rotation without depicting a side bend. |
| core_anti_rotation | obliques | cable | 1 | 2 | `split_stance_cable_pallof` | Two or more records available for review. |
| core_anti_rotation | obliques | bodyweight | 0 | 2 | `quadruped_shoulder_tap`, `high_plank_shoulder_tap` | Two or more records available for review. |
| core_anti_rotation | abs | bodyweight | 1 | 3 | `quadruped_shoulder_tap`, `high_plank_shoulder_tap` | Two or more records available for review. |
| core_lateral | obliques | dumbbell | 1 | 2 | `dumbbell_side_bend` | Two or more records available for review. |

## References

- [Physitrack resisted seated knee extension](https://na.physitrack.com/home-exercise-video/resisted-knee-extension-seated) for the anchored knee-extension setup.
- [Prior catalog audit](catalog-83-gap-audit.md) and [starter-batch notes](starter-batch-1.md) for the reviewed source entries and previously-identified boundaries.
