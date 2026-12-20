# Full catalog coverage baseline

This audit uses the 53 repository scenarios and a snapshot of the 67 IDs listed as approved in [starter-batch-1.md](starter-batch-1.md). It replays eligibility against the repository records, including the new drafts. It does not query live D1; the staging review state and record versions can change.

The snapshot contains 1019 records: 132 starter variants and 887 imported entries. Imported entries can guide sourcing but are not ready to prescribe. A match is a candidate, not certification that the movement or its existing tags are correct.

| Priority | Scenarios | Pass | Review candidates | Needs content or better classification |
|---|---:|---:|---:|---:|
| P0 | 22 | 19 | 3 | 0 |
| P1 | 24 | 7 | 11 | 6 |
| P2 | 7 | 0 | 6 | 1 |

## Unmet scenarios

“Catalog matches” includes unapproved candidates, with the distinct similarity-group count in parentheses. The last column lists up to three candidate IDs, preferring starter entries over raw imports.

| Scenario | Approved eligible / needed | Catalog matches (groups) | Work needed | Review candidates |
|---|---:|---:|---|---|
| Gym, experienced, avoid heavy straining: Hip hinge without heavy bracing | 1 / 3 | 23 (12) | Review existing | `back_extension`, `fedb_alternating_hang_clean`, `fedb_bottoms_up_clean_from_the_hang_position` |
| Gym, experienced, avoid heavy straining: Quad isolation | 1 / 2 | 3 (2) | Review existing | `fedb_leg_extensions`, `fedb_single_leg_leg_extension` |
| Gym, experienced, avoid heavy straining: Overhead press | 2 / 3 | 44 (19) | Review existing | `machine_assisted_dip`, `parallel_bar_dip`, `fedb_alternating_cable_shoulder_press` |
| Home, mini band only, glute focus: hip extension | 2 / 3 | 4 (3) | Review existing | `fedb_flutter_kicks`, `fedb_glute_kickback` |
| Home, mini band only, glute focus: abduction | 2 / 3 | 11 (7) | Review existing | `mini_band_bridge_abduction_pulse`, `mini_band_clamshell`, `mini_band_fire_hydrant` |
| Home, mini band only, glute focus: banded squat | 0 / 2 | 5 (4) | Review existing | `mini_band_squat`, `mini_band_sumo_squat`, `fedb_bodyweight_squat` |
| Home, long band without anchor: Press | 1 / 2 | 9 (3) | Review existing | `long_band_push_up`, `fedb_clock_push_up`, `fedb_isometric_wipers` |
| Home, long band without anchor: Overhead press | 0 / 2 | 2 (2) | Review existing | `long_band_overhead_press`, `fedb_shoulder_press_with_bands` |
| Home, long band without anchor: Row (no anchor) | 0 / 2 | 1 (1) | Check metadata or source new content | `long_band_bent_over_row` |
| Home, long band without anchor: Vertical pull (no anchor) | 0 / 2 | 0 (0) | Check metadata or source new content | None |
| Home, long band without anchor: Hinge | 0 / 2 | 2 (2) | Review existing | `long_band_romanian_deadlift`, `fedb_band_good_morning` |
| Home, long band without anchor: Squat | 0 / 2 | 3 (3) | Review existing | `fedb_bodyweight_squat`, `fedb_freehand_jump_squat`, `fedb_squats_with_bands` |
| Home, long band without anchor: Curl | 0 / 2 | 1 (1) | Check metadata or source new content | `long_band_curl` |
| Home, long band without anchor: Triceps | 1 / 2 | 7 (6) | Review existing | `long_band_overhead_triceps_extension`, `fedb_body_tricep_press`, `fedb_body_up` |
| Home, long band without anchor: Lateral raise | 0 / 2 | 1 (1) | Check metadata or source new content | `long_band_lateral_raise` |
| Short beginner home session, no jumping: Squat | 0 / 2 | 1 (1) | Check metadata or source new content | `fedb_bodyweight_squat` |
| Short beginner home session, no jumping: Glute bridge | 1 / 2 | 6 (5) | Review existing | `fedb_butt_lift_bridge`, `fedb_flutter_kicks`, `fedb_glute_kickback` |
| Short beginner home session, no jumping: Push-up progression | 1 / 2 | 6 (3) | Review existing | `fedb_isometric_wipers`, `fedb_push_up_wide`, `fedb_push_ups_with_feet_elevated` |
| Short beginner home session, no jumping: Pull (no equipment) | 0 / 2 | 0 (0) | Check metadata or source new content | None |
| Short beginner home session, no jumping: Low-impact conditioning | 0 / 2 | 4 (3) | Review existing | `low_impact_cardio_circuit`, `step_jack`, `fedb_shadow_boxing` |
| Home dumbbells + bench: squat | 1 / 3 | 7 (4) | Review existing | `fedb_bodyweight_squat`, `fedb_dumbbell_squat`, `fedb_dumbbell_squat_to_a_bench` |
| Home dumbbells + bench: hinge | 0 / 3 | 2 (2) | Check metadata or source new content | `fedb_dumbbell_clean`, `fedb_stiff_legged_dumbbell_deadlift` |
| Home dumbbells + bench: press | 1 / 3 | 36 (13) | Review existing | `fedb_arnold_dumbbell_press`, `fedb_around_the_worlds`, `fedb_clock_push_up` |
| Home dumbbells + bench: row | 0 / 3 | 4 (3) | Review existing | `fedb_bent_over_two_dumbbell_row`, `fedb_bent_over_two_dumbbell_row_with_palms_in`, `fedb_dumbbell_incline_row` |
| Home pull-up bar: vertical pull | 0 / 2 | 11 (2) | Review existing | `fedb_chin_up`, `fedb_gironda_sternum_chins`, `fedb_gorilla_chin_crunch` |
| Gym, returning, no floor work: core | 2 / 3 | 37 (32) | Review existing | `hanging_knee_raise`, `machine_ab_crunch`, `fedb_advanced_kettlebell_windmill` |
| Gym, beginner, no jumping: conditioning | 0 / 3 | 33 (30) | Review existing | `elliptical_steady`, `stationary_bike_steady`, `treadmill_incline_walk` |

## Equipment and movement gaps

85 plausible pattern × target × equipment combinations have fewer than two records of any status. A single exercise can fill multiple combinations. Some combinations require more equipment, an alternative movement, or a better taxonomy match. These counts do not map one-to-one to new exercises.

| Equipment family | No matching record | One matching record |
|---|---:|---:|
| barbell | 4 | 2 |
| bodyweight | 5 | 3 |
| cable | 8 | 7 |
| dumbbell | 4 | 5 |
| kettlebell | 14 | 0 |
| long_band | 12 | 6 |
| machine | 2 | 2 |
| mini_band | 10 | 1 |

The machine-readable [coverage report](../content/catalog/coverage-report.json) lists the exact combinations.

## Classification defects surfaced by the audit

- The overhead-press scenario accepts dip records under `vertical_push`. A dip is not a substitute for an overhead press. The coverage fixture needs an overhead-specific intent filter.
- The low-strain hinge scenario matches imported clean variants with unreviewed tags. Those records cannot establish low-strain coverage and should stay out of the approved shortlist until their intent and demand tags are reviewed.
- The mini-band squat query accepts some bodyweight records. Keep those as valid kit-compatible alternatives while reporting actual band-loaded options separately.

## Next additions and reviews

- Review existing long-band rows, presses, curls and lateral raises before generating duplicate versions. Add variants only where setup, loading or movement options genuinely expand.
- Broaden home dumbbell hinges and rows. Inspect imported candidates and gym-to-home eligibility first, then author distinct variants and corresponding poses for unresolved gaps.
- Broaden anchored vertical pulls as a separate equipment scenario. Mini loops without an anchor must not inherit that eligibility.
- Expand gym knee-extension and knee-flexion substitutions. Validate them in whole sessions where another eligible exercise has already been used.
- Add scenario fixtures for wall-only and chair-only setups, and test actual swaps after approval. The current scenario count is a bounded coverage measure.
