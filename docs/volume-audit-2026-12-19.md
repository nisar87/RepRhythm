# Weekly volume audit — six-day Chest + Shoulders + Arms plan (2026-12-19)

Staging profile: 6 days (Mon–Thu, Sat, Sun), 60 min, 3+ years, gym (53 items), high-blood-pressure limit,
stored focus `chest, side_delts, biceps, lats` (first three areas count). Catalog: starter batch 1 (67 approved, cat-r118).

* **Before:** plan `prg_3afcc5eaf31866ae9e82b8a5` revision 3, `templates-v3/hybrid_6`, staging build of commit `a998c87`.
  Why showed Shoulders 45, Arms 48.
* **After:** `templates-v4/hybrid_6`, commit `69f02b7`. Your plan rebuilds as revision 4 on your next load.

Counting: a set counts **1** for the muscles its movement is built to train and **×0.5** for helpers (D-21).
"old" = the previous rule, where every primary tag counted as a full set.

Reproduce: `APPROVED=<ids file> EQUIP=<kit json> RESTRICT=high_blood_pressure FOCUS=chest,side_delts,biceps,lats [PROGRAM=<stored body json>] pnpm --filter @reprhythm/planning exec tsx scripts/trace-volume.ts`

## Before: stored revision 3, with the balanced plan it was compared against

```

### stored plan (/tmp/claude-0/s/612756242468/scratchpad/p4/owner-program.json)

Upper A — 55 min, 25 sets
  flat_dumbbell_press                4 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  wide_grip_lat_pulldown             3 sets  vertical_pull      rear_delts ×0.5, biceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  seated_cable_row                   3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  dumbbell_lateral_raise             3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct
  cable_curl                         3 sets  elbow_flexion      biceps direct
  incline_dumbbell_press             3 sets  horizontal_push    front_delts ×0.5, triceps ×0.5

Lower A — 48 min, 21 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  dumbbell_reverse_lunge             3 sets  lunge              
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         
  dead_bug                           3 sets  core_anti_extension 
  overhead_cable_triceps_extension   3 sets  elbow_extension    triceps direct
  cable_lateral_raise                3 sets  shoulder_raise     side_delts direct

Push — 60 min, 26 sets
  flat_dumbbell_press                5 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  incline_dumbbell_press             3 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  cable_lateral_raise                3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct
  machine_lateral_raise              3 sets  shoulder_raise     side_delts direct
  dumbbell_curl                      3 sets  elbow_flexion      biceps direct
  machine_rear_delt_fly              3 sets  rear_delt          rear_delts direct

Pull — 58 min, 25 sets
  pull_up                            4 sets  vertical_pull      biceps ×0.5
  machine_chest_supported_row        3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  one_arm_dumbbell_row               3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  face_pull                          3 sets  rear_delt          rear_delts direct
  dumbbell_hammer_curl               3 sets  elbow_flexion      biceps direct
  cable_lateral_raise                3 sets  shoulder_raise     side_delts direct
  dumbbell_curl                      3 sets  elbow_flexion      biceps direct
  machine_rear_delt_fly              3 sets  rear_delt          rear_delts direct

Legs — 46 min, 21 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  machine_hip_thrust                 3 sets  hip_extension      
  leg_extension                      3 sets  knee_extension     
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         
  dumbbell_curl                      3 sets  elbow_flexion      biceps direct
  overhead_cable_triceps_extension   3 sets  elbow_extension    triceps direct

Lower B — 47 min, 19 sets
  machine_hip_thrust                 4 sets  hip_extension      
  goblet_squat                       3 sets  squat              
  leg_extension                      3 sets  knee_extension     
  lying_leg_curl                     3 sets  knee_flexion       
  machine_hip_abduction              3 sets  hip_abduction      
  pallof_press                       3 sets  core_anti_rotation 

weekly per muscle (direct + indirect = counted | old rule: every primary tag a full set)
  side_delts   15 + 3 = 18 | old 21
  rear_delts   9 + 6 = 15 | old 9
  front_delts  6 + 7.5 = 13.5 | old 21
  biceps       15 + 8 = 23 | old 15
  triceps      12 + 10.5 = 22.5 | old 33

### matched balanced plan

Upper A — 49 min, 22 sets
  flat_dumbbell_press                4 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  wide_grip_lat_pulldown             3 sets  vertical_pull      rear_delts ×0.5, biceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  seated_cable_row                   3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  dumbbell_lateral_raise             3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct
  cable_curl                         3 sets  elbow_flexion      biceps direct

Lower A — 36 min, 15 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  dumbbell_reverse_lunge             3 sets  lunge              
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         
  dead_bug                           3 sets  core_anti_extension 

Push — 40 min, 16 sets
  flat_dumbbell_press                4 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  incline_dumbbell_press             3 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  cable_lateral_raise                3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct

Pull — 40 min, 16 sets
  pull_up                            4 sets  vertical_pull      biceps ×0.5
  machine_chest_supported_row        3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  one_arm_dumbbell_row               3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  face_pull                          3 sets  rear_delt          rear_delts direct
  dumbbell_hammer_curl               3 sets  elbow_flexion      biceps direct

Legs — 34 min, 15 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  machine_hip_thrust                 3 sets  hip_extension      
  leg_extension                      3 sets  knee_extension     
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         

Lower B — 47 min, 19 sets
  machine_hip_thrust                 4 sets  hip_extension      
  goblet_squat                       3 sets  squat              
  leg_extension                      3 sets  knee_extension     
  lying_leg_curl                     3 sets  knee_flexion       
  machine_hip_abduction              3 sets  hip_abduction      
  pallof_press                       3 sets  core_anti_rotation 

weekly per muscle (direct + indirect = counted | old rule: every primary tag a full set)
  side_delts   6 + 3 = 9 | old 12
  rear_delts   3 + 6 = 9 | old 3
  front_delts  6 + 5.5 = 11.5 | old 17
  biceps       6 + 8 = 14 | old 6
  triceps      6 + 8.5 = 14.5 | old 23

### priority vs balanced (sets)
  Legs: dumbbell_curl                                  0 → 3
  Legs: overhead_cable_triceps_extension               0 → 3
  Lower A: cable_lateral_raise                         0 → 3
  Lower A: overhead_cable_triceps_extension            0 → 3
  Pull: cable_lateral_raise                            0 → 3
  Pull: dumbbell_curl                                  0 → 3
  Pull: machine_rear_delt_fly                          0 → 3
  Push: dumbbell_curl                                  0 → 3
  Push: flat_dumbbell_press                            4 → 5
  Push: machine_lateral_raise                          0 → 3
  Push: machine_rear_delt_fly                          0 → 3
  Upper A: incline_dumbbell_press                      0 → 3

### Why this plan? chart
  Chest            15 vs 11 (priority)
  Shoulders        30 vs 15 (priority)  — Side delts 15 vs 6, Rear delts 9 vs 3, Front delts 6 vs 6
  Arms             27 vs 12 (priority)  — Biceps 15 vs 6, Triceps 12 vs 6
  Lats             16 vs 16
  Upper back       19 vs 19
  Front thighs     12 vs 12
  Back of thighs   15 vs 15
  Glutes           19 vs 19
  · Priority: Chest: 15 sets a week instead of 11 (+36%), spread over 2 sessions.
  · Priority: Shoulders: 30 sets a week instead of 15 (+100%), spread over 4 sessions.
  · Priority: Arms: 27 sets a week instead of 12 (+125%), spread over 5 sessions.
  · The rest of your body stays covered: Every other major muscle keeps its usual weekly sets.

session minutes: 55, 48, 60, 58, 46, 47 (cap 60)
```

## After: templates-v4

```

### priority plan (chest, side_delts, biceps, lats)

Upper A — 58 min, 26 sets
  flat_dumbbell_press                5 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  wide_grip_lat_pulldown             3 sets  vertical_pull      rear_delts ×0.5, biceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  seated_cable_row                   3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  dumbbell_lateral_raise             3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct
  cable_curl                         3 sets  elbow_flexion      biceps direct
  incline_dumbbell_press             3 sets  horizontal_push    front_delts ×0.5, triceps ×0.5

Lower A — 36 min, 15 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  dumbbell_reverse_lunge             3 sets  lunge              
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         
  dead_bug                           3 sets  core_anti_extension 

Push — 52 min, 21 sets
  flat_dumbbell_press                5 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  incline_dumbbell_press             3 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  cable_lateral_raise                4 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct
  dumbbell_curl                      3 sets  elbow_flexion      biceps direct

Pull — 54 min, 23 sets
  pull_up                            4 sets  vertical_pull      biceps ×0.5
  machine_chest_supported_row        3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  one_arm_dumbbell_row               3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  face_pull                          4 sets  rear_delt          rear_delts direct
  dumbbell_hammer_curl               3 sets  elbow_flexion      biceps direct
  machine_rear_delt_fly              3 sets  rear_delt          rear_delts direct
  cable_lateral_raise                3 sets  shoulder_raise     side_delts direct

Legs — 39 min, 18 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  machine_hip_thrust                 3 sets  hip_extension      
  leg_extension                      3 sets  knee_extension     
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         
  overhead_cable_triceps_extension   3 sets  elbow_extension    triceps direct

Lower B — 47 min, 19 sets
  machine_hip_thrust                 4 sets  hip_extension      
  goblet_squat                       3 sets  squat              
  leg_extension                      3 sets  knee_extension     
  lying_leg_curl                     3 sets  knee_flexion       
  machine_hip_abduction              3 sets  hip_abduction      
  pallof_press                       3 sets  core_anti_rotation 

weekly per muscle (direct + indirect = counted | old rule: every primary tag a full set)
  side_delts   10 + 3 = 13 | old 16
  rear_delts   7 + 6 = 13 | old 7
  front_delts  6 + 8 = 14 | old 22
  biceps       9 + 8 = 17 | old 9
  triceps      9 + 11 = 20 | old 31

### matched balanced plan

Upper A — 49 min, 22 sets
  flat_dumbbell_press                4 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  wide_grip_lat_pulldown             3 sets  vertical_pull      rear_delts ×0.5, biceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  seated_cable_row                   3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  dumbbell_lateral_raise             3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct
  cable_curl                         3 sets  elbow_flexion      biceps direct

Lower A — 36 min, 15 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  dumbbell_reverse_lunge             3 sets  lunge              
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         
  dead_bug                           3 sets  core_anti_extension 

Push — 40 min, 16 sets
  flat_dumbbell_press                4 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  seated_dumbbell_shoulder_press     3 sets  vertical_push      side_delts ×0.5, front_delts direct, triceps ×0.5
  incline_dumbbell_press             3 sets  horizontal_push    front_delts ×0.5, triceps ×0.5
  cable_lateral_raise                3 sets  shoulder_raise     side_delts direct
  rope_triceps_pushdown              3 sets  elbow_extension    triceps direct

Pull — 40 min, 16 sets
  pull_up                            4 sets  vertical_pull      biceps ×0.5
  machine_chest_supported_row        3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  one_arm_dumbbell_row               3 sets  horizontal_pull    rear_delts ×0.5, biceps ×0.5
  face_pull                          3 sets  rear_delt          rear_delts direct
  dumbbell_hammer_curl               3 sets  elbow_flexion      biceps direct

Legs — 34 min, 15 sets
  dumbbell_romanian_deadlift         3 sets  hinge              
  machine_hip_thrust                 3 sets  hip_extension      
  leg_extension                      3 sets  knee_extension     
  seated_leg_curl                    3 sets  knee_flexion       
  machine_standing_calf_raise        3 sets  calf_raise         

Lower B — 47 min, 19 sets
  machine_hip_thrust                 4 sets  hip_extension      
  goblet_squat                       3 sets  squat              
  leg_extension                      3 sets  knee_extension     
  lying_leg_curl                     3 sets  knee_flexion       
  machine_hip_abduction              3 sets  hip_abduction      
  pallof_press                       3 sets  core_anti_rotation 

weekly per muscle (direct + indirect = counted | old rule: every primary tag a full set)
  side_delts   6 + 3 = 9 | old 12
  rear_delts   3 + 6 = 9 | old 3
  front_delts  6 + 5.5 = 11.5 | old 17
  biceps       6 + 8 = 14 | old 6
  triceps      6 + 8.5 = 14.5 | old 23

### priority vs balanced (sets)
  Legs: overhead_cable_triceps_extension               0 → 3
  Pull: cable_lateral_raise                            0 → 3
  Pull: face_pull                                      3 → 4
  Pull: machine_rear_delt_fly                          0 → 3
  Push: cable_lateral_raise                            3 → 4
  Push: dumbbell_curl                                  0 → 3
  Push: flat_dumbbell_press                            4 → 5
  Upper A: flat_dumbbell_press                         4 → 5
  Upper A: incline_dumbbell_press                      0 → 3

### Why this plan? chart
  Chest            16 vs 11 (priority)
  Shoulders        23 vs 15 (priority)  — Side delts 10 vs 6, Rear delts 7 vs 3, Front delts 6 vs 6
  Arms             18 vs 12 (priority)  — Biceps 9 vs 6, Triceps 9 vs 6
  Lats             16 vs 16
  Upper back       20 vs 19
  Front thighs     12 vs 12
  Back of thighs   15 vs 15
  Glutes           19 vs 19
  · Priority: Chest: 16 sets a week instead of 11 (+45%), spread over 2 sessions.
  · Priority: Shoulders: 23 sets a week instead of 15 (+53%), spread over 3 sessions. Side delts 10, rear delts 7, front delts 6. Other lifts also help, worth about 14 more.
  · Priority: Arms: 18 sets a week instead of 12 (+50%), spread over 4 sessions. Biceps 9, triceps 9. Other lifts also help, worth about 19 more.
  · The rest of your body stays covered: Upper back 20 vs 19 also gets more, from the extra priority exercises.

session minutes: 58, 36, 52, 54, 39, 47 (cap 60)
```
