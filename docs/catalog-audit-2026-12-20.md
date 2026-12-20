# Catalog and planner audit, 2026-12-20

This follows the merge of `codex/exercise-catalog` (cb5f7e0). It counts only approved records, which on staging means review batches 1 and 2. Trace any profile with:

```bash
PROFILE=home_mini_beginner|gym6_hbp pnpm --filter @reprhythm/planning exec tsx scripts/coverage-audit.ts
```

For each muscle the trace lists:
- the approved, eligible options;
- the drafts that would be eligible once approved;
- the excluded records, with the reason (setting, the missing equipment, or the demand tags the limit blocks).

It then lists what the planner actually selects. `test/constrained-coverage.test.ts` pins both profiles.

## Regressions fixed

| Regression | Cause | Fix |
|---|---|---|
| Home hamstring priority added nothing once the two mini-band curls were approved (7 tests failed) | The priority add-on asked for the `secondary` role; both curls are `accessory`, so the slot was silently dropped | An add-on with no pick retries as an accessory; the fallback host matches the pattern or the target. 32 home scenarios tested (7591d47) |
| 6-day gym week with a high-blood-pressure limit: Machine Hip Thrust was the only lower-body main lift | The limit blocks every squat anchor: back squat, hack squat and leg press carry `heavy_bracing`/`breath_hold_risk`. The squat slot was dropped instead of filled | In a gym a main-lift slot may take a primary lift; true anchors still rank first. Lower A uses Goblet Squat, Legs uses Dumbbell Bulgarian Split Squat, Lower B uses Machine Hip Thrust (8df3ced) |
| The Legs day repeated the hip thrust (glutes 27 direct sets) | The squat fix exposed a duplicate | Leg extension takes that slot; glutes 24 |
| Why offered "put one priority first" when no session had room | Reordering cannot change a full week | The choice appears only when some priority got extra work; otherwise Why says "Longer sessions leave room for more" |

## (a) Home beginner, mini loop bands only, 3 × 45

Kit: bodyweight, floor mat, wall, chair, mini loop band.

| Need | Before (batch 1) | Now (batch 1 + 2) | Notes |
|---|---|---|---|
| Lats | none | none | No equipment-free option is useful. A row needs a fixture, and a pull-up needs a bar. Why says: "This kit can’t load lats… Long bands with a door anchor, or dumbbells, would cover them." |
| Biceps | none | none | A mini loop is too short for a curl's range (foot to hand). Long Band Biceps Curl and dumbbell curls exist but need that kit |
| Side delts | none | Mini-Band Bent-Arm Lateral Raise (new, illustrated) | Bent arms keep the wrists close enough for a mini loop to stretch. Light accessory work; 2 sets a week in the 3-day plan |
| Chest | push-up, close-grip push-up | + Wall Push-Up | Incline Push-Up now needs a flat bench, so the wall version is the easier step |
| Hamstrings | single-leg RDL | + both mini-band leg curls | Approved after the priority regression passed |
| Conditioning | none | Low-Impact Cardio Circuit, Step Jack | One conditioning block per session when fat loss is a goal. Strength sets are unchanged (tested against the strength-only week), and every session fits 45 min |

Starter week now:
- chest 10 sets, side delts 2, upper back 3, quads 5, hamstrings 5, glutes 15, abs 4;
- conditioning in all 3 sessions;
- lats 0 and biceps 0, both named as kit limits.

## (b) Experienced gym, 6 days, high blood pressure

The limit blocks `heavy_bracing`, `breath_hold_risk` and `head_below_heart`, and sets stop at least 2 reps short of failure. That leaves out:
- barbell back squat, deadlift, trap-bar deadlift, hip thrust;
- leg press, hack squat, Smith hip thrust;
- barbell bench press and the overhead press.

The limit stays in force. No new entries were needed, because Goblet Squat, Dumbbell Bulgarian Split Squat and Dumbbell Romanian Deadlift are approved and meet it. Why now says:

> Leaves out Barbell Back Squat, Barbell Bench Press, Hack Squat (Machine) and 2 more; similar safer exercises take their place. Main lifts: Goblet Squat, Flat Dumbbell Bench Press, Dumbbell Bulgarian Split Squat instead. Sets stop at least 2 reps short of failure.

Real limit: dumbbell weight caps squat and hinge loading. For an experienced lifter, a long-run lower-body strength goal will need heavier dumbbells or a clinician-cleared return to machines. Weekly direct sets: quads 20, hamstrings 15, glutes 24.

## (c) The 26 remaining coverage rows

Rows are pattern / primary target / equipment family with fewer than two records. Each decision is recorded in `tools/catalog/src/coverage.ts` (`GAP_DECISIONS`). A test fails if a new gap appears without one.

| Rows | Outcome | Reason |
|---|---|---|
| `hip_extension` × hamstrings / lower back × mini band, long band, barbell, dumbbell, kettlebell, cable, machine (14) | Taxonomy correction | Hip extension is glute work. Hamstrings are primary under hinge and knee flexion, which are covered. Lower back stays secondary |
| `rear_delt/rear_delts/mini_band` | Not applicable | A mini loop cannot stretch over the pull-apart range; Prone T-Raise needs no kit |
| `scapular/traps/mini_band` | Not applicable | A mini loop gives no useful load; Prone Y-Raise needs no kit |
| `knee_flexion/hamstrings/dumbbell` | Not applicable | A dumbbell held between the feet is not secure; Dumbbell RDL covers hamstrings |
| `horizontal_pull/lats/bodyweight` | Not applicable (equipment) | A row needs a fixture: bar, rings, suspension trainer, or a long band with an anchor. Those are explicit equipment |
| `lunge/glutes/barbell`, `step_up/glutes/barbell` | Accepted at one | Dumbbell and kettlebell versions cover the movement with less balance risk |
| `hip_adduction/adductors/bodyweight` | Accepted at one | Side-lying adduction covers it; a Copenhagen plank is advanced and needs a bench |
| `knee_extension/quads/cable` | Accepted at one | Gyms with cables usually have a leg extension machine |
| `knee_extension/quads/bodyweight` | Accepted at one | Seated extension plus squats and lunges cover quads; a reverse Nordic is advanced knee loading |
| `shoulder_rotation/rear_delts/mini_band` | Open | External rotation trains the rotator cuff, which the target list lacks. This needs a shared taxonomy change |
| `core_rotation/obliques/long_band` | Open | Needs an anchored chop whose picture shows the torso turning; the 2-D figure cannot draw that yet |
| `core_rotation/obliques/bodyweight` | Open | A second option needs a picture of active rotation, not a side bend |

The coverage report now lists 8 rows, each with its decision. Three remain open, and none of them changes a user's main training or swap choices.

## Review batch 2 (`content/catalog/reviews/starter-batch-2.mjs`)

**Re-reviewed: 18 approved records.** The catalog pass changed these in place without a version bump. Each one becomes version + 1 and is approved against that exact content.
- Most changes are:
  - home settings for dumbbell exercises;
  - substitution edges to draft records, which stay hidden until those records are approved.
- Two records were narrowed:
  - Incline Push-Up now needs a flat bench;
  - Bodyweight Calf Raise is now on flat ground.
- One record was corrected: Cable Standing Hip Abduction now lists the ankle cuff it needs.

**Added: 7 records.**
- Mini-Band Prone Leg Curl (setup text fixed: it described a cable)
- Mini-Band Standing Leg Curl
- Mini-Band Bent-Arm Lateral Raise (new)
- Wall Push-Up
- Bodyweight Squat
- Low-Impact Cardio Circuit
- Step Jack
