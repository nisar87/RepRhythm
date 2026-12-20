# Audit of all 83 thin catalog combinations

Baseline commit `5d82f89`. A combination is a movement pattern, intentional primary target, and equipment family. This is an inventory audit. Registered exercise records and reviewed, published workouts are different release stages.

This round adds 23 drafts with exact-variant pose pairs. Of the 83 baseline combinations, **17** reached the two-record threshold, **8** gained a draft but remain thin, and **58** still have no new record. Drafts do not count toward staging readiness until reviewed.

Kettlebell squat, hinge, lunge, step-up, row and carry families were grouped by meaningful loading or movement differences. Existing imported records were checked for equivalent names or movements; raw imported entries remain reference data. The reviewed catalog uses original cues and illustrations.

| Pattern | Target | Equipment | Before | After | New or existing candidate IDs | Disposition |
|---|---|---|---:|---:|---|---|
| squat | quads | mini_band | 1 | 1 | `mini_band_squat` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| squat | glutes | long_band | 1 | 1 | `long_band_squat` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hinge | glutes | long_band | 1 | 2 | `long_band_good_morning` | Two or more records now exist. Review drafts before use. |
| lunge | quads | mini_band | 0 | 2 | `mini_band_reverse_lunge`, `mini_band_split_squat` | Two or more records now exist. Review drafts before use. |
| lunge | glutes | mini_band | 0 | 2 | `mini_band_reverse_lunge`, `mini_band_split_squat` | Two or more records now exist. Review drafts before use. |
| lunge | quads | long_band | 0 | 2 | `long_band_reverse_lunge`, `long_band_split_squat` | Two or more records now exist. Review drafts before use. |
| lunge | glutes | long_band | 0 | 2 | `long_band_reverse_lunge`, `long_band_split_squat` | Two or more records now exist. Review drafts before use. |
| step_up | quads | mini_band | 0 | 0 | — | Variation review. Verify a useful resistance path and control of the loop before adding a new record. |
| step_up | glutes | mini_band | 0 | 0 | — | Variation review. Verify a useful resistance path and control of the loop before adding a new record. |
| hip_extension | hamstrings | mini_band | 0 | 0 | — | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | mini_band | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_extension | hamstrings | long_band | 0 | 0 | — | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | long_band | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_abduction | glute_med | long_band | 0 | 0 | — | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| hip_adduction | adductors | long_band | 1 | 1 | `fedb_band_hip_adductions` | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| knee_flexion | hamstrings | mini_band | 0 | 0 | — | Variation review. Verify a useful resistance path and control of the loop before adding a new record. |
| knee_flexion | hamstrings | long_band | 1 | 1 | `fedb_seated_band_hamstring_curl` | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| knee_extension | quads | long_band | 0 | 0 | — | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| calf_raise | calves | long_band | 1 | 1 | `fedb_calf_raises_with_bands` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| vertical_pull | lats | long_band | 1 | 1 | `long_band_anchored_lat_pulldown` | Anchor-specific variant. Check anchor angle, required equipment, and distinct movement intent. |
| rear_delt | rear_delts | mini_band | 0 | 0 | — | Variation review. Verify a useful resistance path and control of the loop before adding a new record. |
| shoulder_rotation | rear_delts | mini_band | 0 | 0 | — | Variation review. Verify a useful resistance path and control of the loop before adding a new record. |
| scapular | traps | mini_band | 0 | 0 | — | Variation review. Verify a useful resistance path and control of the loop before adding a new record. |
| core_anti_extension | abs | long_band | 0 | 0 | — | Anchor-specific variant. Check anchor angle, required equipment, and distinct movement intent. |
| core_rotation | obliques | long_band | 0 | 0 | — | Anchor-specific variant. Check anchor angle, required equipment, and distinct movement intent. |
| core_anti_rotation | obliques | long_band | 0 | 1 | `long_band_pallof_press` | Anchor-specific variant. Check anchor angle, required equipment, and distinct movement intent. |
| core_anti_rotation | abs | long_band | 0 | 1 | `long_band_pallof_press` | Anchor-specific variant. Check anchor angle, required equipment, and distinct movement intent. |
| squat | glutes | kettlebell | 0 | 2 | `kettlebell_goblet_squat`, `double_kettlebell_front_squat` | Two or more records now exist. Review drafts before use. |
| squat | quads | cable | 0 | 1 | `cable_goblet_squat` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| squat | glutes | cable | 0 | 1 | `cable_goblet_squat` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hinge | glutes | kettlebell | 0 | 2 | `kettlebell_romanian_deadlift`, `kettlebell_single_leg_rdl` | Two or more records now exist. Review drafts before use. |
| hinge | hamstrings | cable | 1 | 1 | `cable_pull_through` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hinge | glutes | cable | 1 | 1 | `cable_pull_through` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| lunge | glutes | barbell | 0 | 0 | — | Advanced variant. Check need, safe loading setup, balance demands and available simpler substitutions. |
| lunge | quads | kettlebell | 0 | 2 | `kettlebell_goblet_reverse_lunge`, `kettlebell_suitcase_reverse_lunge` | Two or more records now exist. Review drafts before use. |
| lunge | glutes | kettlebell | 0 | 2 | `kettlebell_goblet_reverse_lunge`, `kettlebell_suitcase_reverse_lunge` | Two or more records now exist. Review drafts before use. |
| lunge | quads | cable | 0 | 1 | `cable_reverse_lunge` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| lunge | glutes | cable | 0 | 1 | `cable_reverse_lunge` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| step_up | quads | barbell | 1 | 1 | `fedb_barbell_step_ups` | Advanced variant. Check need, safe loading setup, balance demands and available simpler substitutions. |
| step_up | glutes | barbell | 0 | 0 | — | Advanced variant. Check need, safe loading setup, balance demands and available simpler substitutions. |
| step_up | glutes | dumbbell | 1 | 1 | `dumbbell_step_up` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| step_up | quads | kettlebell | 0 | 2 | `kettlebell_goblet_step_up`, `kettlebell_suitcase_step_up` | Two or more records now exist. Review drafts before use. |
| step_up | glutes | kettlebell | 0 | 2 | `kettlebell_goblet_step_up`, `kettlebell_suitcase_step_up` | Two or more records now exist. Review drafts before use. |
| step_up | quads | bodyweight | 1 | 1 | `bodyweight_step_up` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hip_extension | hamstrings | barbell | 0 | 0 | — | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | barbell | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_extension | glutes | dumbbell | 0 | 1 | `dumbbell_floor_glute_bridge` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hip_extension | hamstrings | dumbbell | 0 | 0 | — | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | dumbbell | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_extension | glutes | kettlebell | 0 | 0 | — | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hip_extension | hamstrings | kettlebell | 0 | 0 | — | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | kettlebell | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_extension | hamstrings | cable | 1 | 1 | `cable_pull_through` | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | cable | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_extension | hamstrings | machine | 0 | 0 | — | Check direct target through execution. Bridges can overlap with hamstrings without serving as hamstring isolation. |
| hip_extension | lower_back | machine | 0 | 0 | — | Target review. Hip extension and lumbar loading should be tracked separately. |
| hip_abduction | glute_med | cable | 1 | 1 | `cable_standing_hip_abduction` | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| hip_abduction | glute_med | bodyweight | 0 | 1 | `unloaded_side_lying_hip_abduction` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| hip_adduction | adductors | cable | 1 | 1 | `fedb_cable_hip_adduction` | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| hip_adduction | adductors | bodyweight | 0 | 0 | — | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| knee_flexion | hamstrings | cable | 0 | 0 | — | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| knee_flexion | hamstrings | dumbbell | 0 | 0 | — | Equipment review. Use a verified secure setup; a loose dumbbell between the feet is not an approved substitute. |
| knee_extension | quads | cable | 0 | 0 | — | Attachment review. Encode the correct cuff or anchor in inventory before enabling a loaded variant. |
| knee_extension | quads | bodyweight | 0 | 0 | — | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| horizontal_pull | lats | barbell | 1 | 1 | `landmine_t_bar_row` | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| horizontal_pull | lats | kettlebell | 0 | 2 | `kettlebell_bent_over_row`, `kettlebell_supported_row` | Two or more records now exist. Review drafts before use. |
| horizontal_pull | lats | bodyweight | 0 | 0 | — | Equipment boundary. Require a suitable low bar or suspension support; do not prescribe furniture improvisations. |
| vertical_pull | lats | machine | 1 | 1 | `machine_assisted_pull_up` | Machine-specific. Review assisted or supported vertical-pull alternatives against exact equipment. |
| elbow_flexion | biceps | kettlebell | 0 | 0 | — | Review existing source candidates first. Add a mechanically distinct variant if the selection stays thin. |
| shoulder_raise | side_delts | machine | 1 | 1 | `machine_lateral_raise` | Machine-specific. Add an alternate only if seat/lever configuration and controls differ meaningfully. |
| scapular | traps | dumbbell | 1 | 1 | `fedb_dumbbell_shrug` | Illustration gap. Verify movement-specific shoulder position in the pose engine before drafting an extra record. |
| scapular | traps | cable | 1 | 1 | `fedb_cable_shrugs` | Illustration gap. Verify movement-specific shoulder position in the pose engine before drafting an extra record. |
| core_anti_extension | abs | cable | 0 | 0 | — | Content review. Verify loading direction so the same exercise is not counted under unrelated trunk actions. |
| core_rotation | obliques | bodyweight | 1 | 1 | `fedb_russian_twist` | Content review. Verify loading direction so the same exercise is not counted under unrelated trunk actions. |
| core_anti_rotation | obliques | cable | 1 | 1 | `pallof_press` | Content review. Verify loading direction so the same exercise is not counted under unrelated trunk actions. |
| core_anti_rotation | obliques | bodyweight | 0 | 0 | — | Content review. Verify loading direction so the same exercise is not counted under unrelated trunk actions. |
| core_anti_rotation | abs | bodyweight | 1 | 1 | `bird_dog` | Content review. Verify loading direction so the same exercise is not counted under unrelated trunk actions. |
| core_lateral | obliques | dumbbell | 1 | 1 | `fedb_dumbbell_side_bend` | Content review. Verify loading direction so the same exercise is not counted under unrelated trunk actions. |
| carry | traps | dumbbell | 1 | 2 | `dumbbell_suitcase_carry` | Two or more records now exist. Review drafts before use. |
| carry | full_body | dumbbell | 1 | 2 | `dumbbell_suitcase_carry` | Two or more records now exist. Review drafts before use. |
| carry | forearms | kettlebell | 0 | 2 | `kettlebell_farmers_carry`, `kettlebell_suitcase_carry` | Two or more records now exist. Review drafts before use. |
| carry | traps | kettlebell | 0 | 2 | `kettlebell_farmers_carry`, `kettlebell_suitcase_carry` | Two or more records now exist. Review drafts before use. |
| carry | full_body | kettlebell | 0 | 2 | `kettlebell_farmers_carry`, `kettlebell_suitcase_carry` | Two or more records now exist. Review drafts before use. |

## Source checks

- [ACE kettlebell carry reference](https://www.acefitness.org/resources/everyone/exercise-library/389/suitcase-carry/) for the two-bell walk. In the app the one-sided suitcase walk and two-bell farmer walk are distinct entries.
- [Existing exercise and equipment review notes](catalog-gap-expansion.md) and [starter catalog review](starter-batch-1.md) for the movement variants and equipment requirements used as authoring references.

The two equipment-limited program scenarios remain visible in the generated coverage report. Re-run the coverage fixtures with actual staging approvals after review and publication.
