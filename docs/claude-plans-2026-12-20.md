# Claude-designed programs on staging, 20 Dec 2026

Commit `ef1d9f2` on `claude/confident-tesla-nxxsvn` was deployed to staging as version `d09bb89b`.

Each profile was tested on a disposable account with `apps/worker/scripts/claude-e2e.ts`, and the accounts were deleted afterwards. The comparisons come from `packages/planning/scripts/compare-programs.ts`.

| Profile | Status seen | Plan source activated | Today runs it | Routine changes reuse it |
| --- | --- | --- | --- | --- |
| Owner 6-day gym (copy of the owner's settings, `high_blood_pressure`, priorities Chest, Shoulders, Arms) | running → personal after 83 s | **claude** (claude-opus-5-5, program-v4, guidance-2026-12-20b) | yes | yes: shorten, swap, moved weekday, asking again |
| Beginner home, mini loop bands, 3×45 min, muscle gain + fat loss | running → personal after 64 s | **claude** (same versions) | yes | yes |

An earlier run, before the fixes in `e9a3d6e`, rejected Claude's 6-day plan with `quality:priority_arms,priority_back`. In that run the starter plan stayed active, and the status read "The personal plan didn't give your priorities enough extra work, so your starter plan stays." That run is the failure-path evidence.

How to read the tables:

- "16 × 2 (+0)" means 16 direct weekly sets over 2 sessions, plus 0 assisting sets counted at half.
- ★ marks a priority muscle.
- Claude's own words are in its rationale. The tables are recounted by the app from the actual prescriptions.

## Owner 6-day gym profile

### Sessions
| | Template | Claude |
|---|---|---|
| Block | 5 weeks, lighter week 5 | 5 weeks, lighter week 5 |
| Day 1 | **Upper A** · 58 min · 26 sets<br>Flat Dumbbell Bench Press 5×6–10<br>Lat Pulldown (Wide Grip) 3×8–12<br>Seated Dumbbell Shoulder Press 3×10–12<br>Seated Cable Row 3×10–12<br>Dumbbell Lateral Raise 3×12–15<br>Rope Triceps Pushdown 3×12–15<br>Cable Biceps Curl 3×12–15<br>Incline Dumbbell Press 3×10–12 | **Upper A** · 58 min · 26 sets<br>Flat Dumbbell Bench Press 5×6–10<br>Incline Dumbbell Press 3×10–12<br>Lat Pulldown (Wide Grip) 3×8–12<br>Seated Dumbbell Shoulder Press 3×10–12<br>Seated Cable Row 3×10–12<br>Dumbbell Lateral Raise 3×12–15<br>Cable Biceps Curl 3×12–15<br>Rope Triceps Pushdown 3×12–15 |
| Day 2 | **Lower A** · 36 min · 15 sets<br>Dumbbell Romanian Deadlift 3×8–12<br>Dumbbell Reverse Lunge 3×10–12<br>Seated Leg Curl 3×12–15<br>Standing Calf Raise Machine 3×12–15<br>Dead Bug 3×12–15 | **Lower A** · 36 min · 15 sets<br>Dumbbell Romanian Deadlift 3×8–12<br>Dumbbell Reverse Lunge 3×10–12<br>Seated Leg Curl 3×12–15<br>Standing Calf Raise Machine 3×12–15<br>Dead Bug 3×12–15 |
| Day 3 | **Push** · 52 min · 21 sets<br>Flat Dumbbell Bench Press 5×6–10<br>Seated Dumbbell Shoulder Press 3×8–12<br>Incline Dumbbell Press 3×10–12<br>Cable Lateral Raise 4×12–15<br>Rope Triceps Pushdown 3×12–15<br>Dumbbell Biceps Curl (Alternating) 3×12–15 | **Push** · 57 min · 24 sets<br>Flat Dumbbell Bench Press 5×6–10<br>Seated Dumbbell Shoulder Press 3×8–12<br>Incline Dumbbell Press 3×10–12<br>Cable Chest Fly 3×12–15<br>Cable Lateral Raise 4×12–15<br>Rope Triceps Pushdown 3×12–15<br>Dumbbell Biceps Curl (Alternating) 3×12–15 |
| Day 4 | **Pull** · 54 min · 23 sets<br>Pull-Up 4×6–10<br>Chest-Supported Row (Machine) 3×8–12<br>One-Arm Dumbbell Row 3×10–12<br>Cable Face Pull 4×12–15<br>Dumbbell Hammer Curl 3×12–15<br>Rear Delt Fly (Machine) 3×12–15<br>Cable Lateral Raise 3×12–15 | **Pull** · 54 min · 23 sets<br>Pull-Up 4×6–10<br>Chest-Supported Row (Machine) 3×8–12<br>One-Arm Dumbbell Row 3×10–12<br>Cable Face Pull 4×12–15<br>Dumbbell Hammer Curl 3×12–15<br>Rear Delt Fly (Machine) 3×12–15<br>Cable Lateral Raise 3×12–15 |
| Day 5 | **Legs** · 39 min · 18 sets<br>Dumbbell Romanian Deadlift 3×8–12<br>Hip Thrust Machine 3×10–12<br>Leg Extension 3×12–15<br>Seated Leg Curl 3×12–15<br>Standing Calf Raise Machine 3×12–15<br>Overhead Cable Triceps Extension 3×12–15 | **Legs** · 45 min · 21 sets<br>Dumbbell Romanian Deadlift 3×8–12<br>Hip Thrust Machine 3×10–12<br>Leg Extension 3×12–15<br>Seated Leg Curl 3×12–15<br>Standing Calf Raise Machine 3×12–15<br>Overhead Cable Triceps Extension 3×12–15<br>Cable Biceps Curl 3×12–15 |
| Day 6 | **Lower B** · 47 min · 19 sets<br>Hip Thrust Machine 4×6–10<br>Goblet Squat 3×8–12<br>Leg Extension 3×10–12<br>Lying Leg Curl 3×10–12<br>Hip Abduction Machine 3×12–15<br>Cable Pallof Press 3×12–15 | **Lower B** · 47 min · 19 sets<br>Hip Thrust Machine 4×6–10<br>Goblet Squat 3×8–12<br>Leg Extension 3×10–12<br>Lying Leg Curl 3×10–12<br>Hip Abduction Machine 3×12–15<br>Cable Pallof Press 3×12–15 |

### Weekly sets per muscle (direct, sessions; +indirect at half)
| Muscle | Template | Claude | Change |
|---|---|---|---|
| chest ★ | 16 × 2 (+0) | 19 × 2 (+0) | +3 |
| lats | 16 × 2 (+0) | 16 × 2 (+0) | = |
| upper_back | 20 × 2 (+2) | 20 × 2 (+2) | = |
| side_delts ★ | 10 × 3 (+3) | 10 × 3 (+3) | = |
| quads | 12 × 3 (+0) | 12 × 3 (+0) | = |
| hamstrings | 15 × 3 (+5) | 15 × 3 (+5) | = |
| glutes | 19 × 3 (+2) | 19 × 3 (+2) | = |
| front_delts | 6 × 2 (+8) | 6 × 2 (+10) | = |
| rear_delts | 7 × 1 (+6) | 7 × 1 (+6) | = |
| biceps ★ | 9 × 3 (+8) | 12 × 4 (+8) | +3 |
| triceps | 9 × 3 (+11) | 9 × 3 (+11) | = |
| area:chest | 16 × 2 (+0) | 19 × 2 (+0) | +3 |
| area:shoulders | 23 × 3 (+14) | 23 × 3 (+16) | = |
| area:arms | 18 × 4 (+19) | 21 × 4 (+19) | +3 |
| area:back | 20 × 2 (+2) | 20 × 2 (+2) | = |

### Prescription style
| | Template | Claude |
|---|---|---|
| Weekly working sets | 122 | 128 |
| Different exercises | 28 | 29 |
| Anchor + primary lifts | 10 items, reps 7.2–11.2, rest 132 s, RIR 2 | 10 items, reps 7.2–11.2, rest 132 s, RIR 2 |
| Accessories | 28 items, reps 11.4–14, rest 69.6 s, RIR 1 | 30 items, reps 11.4–14.1, rest 69 s, RIR 1 |
| Progression rules | reps_then_load_v1, hold_v1 | reps_then_load_v1, hold_v1 |

### Exercises
- Added by Claude: Cable Chest Fly
- Dropped from template: none
- Kept: 28

### Claude's rationale (guidance guidance-2026-12-20b, claude-opus-5-5, program-v4)
> A 6-day upper/lower and push/pull/legs rotation with extra chest, side-delt and biceps work, steady main lifts to track progress, and a lighter week 5.
- **Cable fly added to Push day (3 sets)** — Chest is your top priority, so it rises from 16 to 19 direct sets a week across two sessions. The fly adds a new angle while the flat press stays the measured lift.
  - Evidence: G-PRIORITY (RepRhythm decision D-21/D-22, applying G-DOSE and G-FREQ); G-DOSE (Schoenfeld, Ogborn & Krieger 2017, J Sports Sci 35:1073 (weekly sets dose-response); ACSM 2026); G-ANCHOR (Kassiano et al. 2022, J Strength Cond Res (exercise variation and hypertrophy, systematic review))
- **Cable curl added to Legs day (3 sets)** — Biceps is a priority, so it goes from 9 to 12 direct sets and from 2 to 3 sessions. Legs day has spare time, so no other muscle loses sets.
  - Evidence: G-PRIORITY (RepRhythm decision D-21/D-22, applying G-DOSE and G-FREQ); G-FREQ (Schoenfeld, Ogborn & Krieger 2016, Sports Med 46:1689 (training frequency meta-analysis); ACSM 2026); G-DOSE (Schoenfeld, Ogborn & Krieger 2017, J Sports Sci 35:1073 (weekly sets dose-response); ACSM 2026)
- **Upper A reordered: incline press right after flat press, curls before pushdowns** — Your priority muscles are trained first, while you are fresh. Total sets and rest in Upper A stay the same, so it still fits 60 minutes.
  - Evidence: G-PRIORITY (RepRhythm decision D-21/D-22, applying G-DOSE and G-FREQ); G-REST (Singer et al. 2024, Front Sports Act Living 6:1429789 (rest interval meta-analysis); Schoenfeld et al. 2016, J Strength Cond Res 30:1805)
- **Everything else kept from the reviewed template** — The split, rep ranges, rest times, effort and 5-week block with a lighter final week already suit 7 years of training at 6 days a week.
  - Evidence: G-DELOAD (Bell et al. 2022, Sports Med Open (deloading in strength and physique sports: Delphi consensus)); G-RIR (Refalo et al. 2023, Sports Med 53:649 (proximity to failure meta-analysis); ACSM 2026); G-ANCHOR (Kassiano et al. 2022, J Strength Cond Res (exercise variation and hypertrophy, systematic review))


## Beginner home, mini loop bands

### Sessions
| | Template | Claude |
|---|---|---|
| Block | 5 weeks, lighter week 5 | 5 weeks, lighter week 5 |
| Day 1 | **Full body A** · 26 min · 10 sets<br>Bulgarian Split Squat (Bodyweight, Back Foot on Chair) 3×8–12<br>Push-Up 3×8–12<br>Mini Band Glute Bridge 2×10–12<br>Dead Bug 2×12–15 | **Full body A** · 26 min · 10 sets<br>Bulgarian Split Squat (Bodyweight, Back Foot on Chair) 3×8–12<br>Push-Up 3×8–12<br>Mini Band Glute Bridge 2×10–12<br>Dead Bug 2×12–15 |
| Day 2 | **Full body B** · 34 min · 15 sets<br>Bodyweight Single-Leg Romanian Deadlift 3×10–15<br>Pike Push-Up 3×8–12<br>Prone T Raise 3×10–15<br>Bodyweight Reverse Lunge 2×10–12<br>Incline Push-Up 2×12–15<br>Bird Dog 2×12–15 | **Full body B** · 37 min · 16 sets<br>Push-Up 3×8–12<br>Bodyweight Single-Leg Romanian Deadlift 3×10–15<br>Pike Push-Up 3×8–12<br>Bodyweight Reverse Lunge 2×10–12<br>Prone T Raise 3×10–15<br>Bird Dog 2×12–15 |
| Day 3 | **Full body C** · 28 min · 12 sets<br>Mini Band Hip Thrust (Shoulders on Sofa) 3×8–12<br>Push-Up 3×8–12<br>Bodyweight Single-Leg Romanian Deadlift 2×10–15<br>Close-Grip Push-Up 2×12–15<br>Bodyweight Calf Raise 2×12–15 | **Full body C** · 28 min · 12 sets<br>Mini Band Hip Thrust (Shoulders on Sofa) 3×8–12<br>Push-Up 3×8–12<br>Bodyweight Single-Leg Romanian Deadlift 2×10–15<br>Close-Grip Push-Up 2×12–15<br>Bodyweight Calf Raise 2×12–15 |

### Weekly sets per muscle (direct, sessions; +indirect at half)
| Muscle | Template | Claude | Change |
|---|---|---|---|
| chest | 10 × 3 (+2) | 11 × 3 (+2) | +1 |
| lats | 0 | 0 | = |
| upper_back | 3 × 1 (+0) | 3 × 1 (+0) | = |
| side_delts | 0 × 0 (+2) | 0 × 0 (+2) | = |
| quads | 5 × 2 (+2) | 5 × 2 (+2) | = |
| hamstrings | 5 × 2 (+4) | 5 × 2 (+4) | = |
| glutes | 15 × 3 (+1) | 15 × 3 (+1) | = |
| front_delts | 3 × 3 (+5) | 3 × 3 (+6) | = |
| rear_delts | 3 × 1 (+0) | 3 × 1 (+0) | = |
| biceps | 0 | 0 | = |
| triceps | 2 × 3 (+6) | 2 × 3 (+6) | = |
| area:chest | 10 × 3 (+2) | 11 × 3 (+2) | +1 |
| area:shoulders | 6 × 3 (+5) | 6 × 3 (+6) | = |
| area:arms | 2 × 3 (+6) | 2 × 3 (+6) | = |
| area:back | 3 × 1 (+0) | 3 × 1 (+0) | = |

### Prescription style
| | Template | Claude |
|---|---|---|
| Weekly working sets | 37 | 38 |
| Different exercises | 13 | 12 |
| Anchor + primary lifts | 5 items, reps 8–12, rest 102 s, RIR 3 | 5 items, reps 8–12, rest 108 s, RIR 3 |
| Accessories | 10 items, reps 11–14.4, rest 63 s, RIR 2.7 | 10 items, reps 10.6–14.1, rest 66 s, RIR 2.7 |
| Progression rules | hold_v1, band_progression_v1 | hold_v1, band_progression_v1 |

### Exercises
- Added by Claude: none
- Dropped from template: Incline Push-Up
- Kept: 12

### Claude's rationale (guidance guidance-2026-12-20b, claude-opus-5-5, program-v4)
> Five weeks of three full-body home sessions with bodyweight and a mini band. Add reps each week, then take an easier fifth week to recover.
- **Push-up becomes Session B's anchor instead of incline push-ups** — Each session now has one steady lift to track, and the push-up is the best fit for B at home. Chest still gets about 11 sets a week over three sessions.
  - Evidence: G-ANCHOR (Kassiano et al. 2022, J Strength Cond Res (exercise variation and hypertrophy, systematic review)); G-DOSE (Schoenfeld, Ogborn & Krieger 2017, J Sports Sci 35:1073 (weekly sets dose-response); ACSM 2026); G-FREQ (Schoenfeld, Ogborn & Krieger 2016, Sports Med 46:1689 (training frequency meta-analysis); ACSM 2026)
- **Pike push-up used as a secondary lift instead of a primary** — This matches how the move is meant to be used and keeps the shoulder work at a level that suits a new lifter. Reps still build week by week.
  - Evidence: G-NOVICE (ACSM 2026; ACSM 2009 progression models position stand, Med Sci Sports Exerc 41:687); G-START (ACSM Position Stand 2026, Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults (overview of 137 reviews), Med Sci Sports Exerc)
- **All strength work kept as the base for fat loss** — Your kit list has no conditioning moves, so the lifting stays in full. It supports both muscle gain and fat loss.
  - Evidence: G-FATLOSS (ACSM 2026); G-DOSE (Schoenfeld, Ogborn & Krieger 2017, J Sports Sci 35:1073 (weekly sets dose-response); ACSM 2026)

