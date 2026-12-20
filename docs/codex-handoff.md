# Handoff to Codex: exercise catalog and assets

Claude Code owns program generation on `claude/confident-tesla-nxxsvn`. Codex owns
catalog coverage and exercise assets on `codex/exercise-catalog`, starting from
`4b2940d`. Both branches stay separate from `main` for now.

## Shared contracts: agree before changing

Talk to Claude Code before changing any of these, because the planner,
validator, staging data and saved programs depend on them:

- The exercise schema: `Exercise` in `packages/contracts/src/exercise.ts`, plus
  the taxonomy (`packages/contracts/src/taxonomy.ts`: patterns, roles,
  targets, equipment ids, restriction codes).
- Existing exercise **ids**. Saved programs, workout history and the review
  records on staging refer to them. Add new ids rather than renaming, and
  retire old ones through review.
- `PoseSet` in `packages/contracts/src/pose.ts`.

Adding records in the current format needs no agreement. Neither does adding
poses, cues, substitution edges or restriction tags to new records.

Planner-side contract changes made on this branch (they don't touch the
catalog schema):

- `ProgramBody` has two optional fields: `rationale` and `guidanceVersion`.
- `WorkoutItem` has a new field, `mainTargets`.

## Where things are

| What | Path |
| --- | --- |
| Exercise records (generated) | `content/catalog/starter/gym.json`, `content/catalog/starter/home-bands.json` |
| Record sources (edit these) | `content/catalog/starter/src/gym-lower.mjs`, `gym-upper.mjs`, `gym-cardio.mjs`, `home.mjs`, helpers in `lib.mjs` |
| Build sources → JSON | `node content/catalog/starter/src/build.mjs` (writes to an absolute path, `/home/user/RepRhythm/...`; adjust if your checkout differs) |
| Illustrations (start/finish poses) | `packages/mannequin/catalog-poses/<exerciseId>.ts`, one `export default` PoseSet per exercise; authoring guide in `packages/contracts/src/pose.ts` |
| Pose tool | `cd packages/mannequin && npx tsx catalog-poses/tool.ts render <id>…`, `… check`, `… sheet`, `… apply` (writes `media.pose` into the JSON) |
| Imported candidates (not prescribable) | `content/catalog/imported/fedb.json` |
| Coverage scenarios and report | `content/catalog/coverage-scenarios.json`, `content/catalog/COVERAGE.md` |
| Review batches | `content/catalog/reviews/starter-batch-1.mjs` (the 67 approved ids), `apply-review.mjs` |
| Upload to staging review queue | `apps/worker/scripts/upload-catalog.ts` (needs the dev-tools key from the Worker secret; never commit it) |

## Validation commands

```bash
pnpm catalog:validate
```

```bash
cd packages/mannequin && npx tsx catalog-poses/tool.ts check
```

```bash
pnpm --filter @reprhythm/mannequin test
```

```bash
pnpm --filter @reprhythm/catalog-tools test
```

```bash
pnpm catalog:coverage
```

```bash
pnpm test && pnpm typecheck
```

The commands, in order:

1. Schema, ids and edges of every record.
2. Every pose file validates.
3. Poses render and match their records.
4. The catalog tools' tests.
5. Coverage across the kit/place/limit scenarios.
6. Everything, including the planning tests that build plans from the approved set.

`content/catalog/starter/src/validate.ts` is out of date: it reports 129 "lifecycle fields" errors against the current schema. Use `pnpm catalog:validate` instead.

New records start as `draft`, and only `approved` records are eligible for
workouts, starter plans, swaps and Claude's shortlist. After review, add the
ids to a new batch file (for example `starter-batch-2.mjs`) next to batch 1.
Several tests and scripts parse `BATCH` from `starter-batch-1.mjs`, so tell
Claude Code the new file name and they'll read both.

## Gaps found in the planner tests (20 Dec 2026, approved set of 67)

From `apps/worker/scripts/claude-e2e.ts` and `packages/planning/scripts/compare-programs.ts`
on two staging profiles:

**1. Beginner at home with mini loop bands only** (bodyweight, mat, wall, chair, mini band). 20 approved exercises are eligible.

- **No lats, biceps or side-delt work at all.** Upper back has only `prone_y_raise` / `prone_t_raise`, and triceps only `close_grip_push_up`. Claude's plan had 0 weekly sets for lats, biceps and side delts. Useful additions: mini-band options that don't need an anchor point, such as a standing mini-band curl, a lateral raise, a pull-apart or face-pull variant, and a seated or kneeling row. Also add a home vertical/horizontal pull if a kit item allows one, such as a door or table row; that needs an equipment id, so agree it first.
- **No home conditioning.** `low_impact_cardio_circuit` and `step_jack` exist as drafts and need review. The user had a fat-loss goal, and Claude noted it couldn't add conditioning.
- **Drafts that would help once reviewed** (they're in `home-bands.json`, not yet approved):
  - mini band only: `mini_band_squat`, `mini_band_sumo_squat`, `bodyweight_squat`, `wall_sit`, `side_plank`, `glute_bridge_march`, `frog_pump`, `mini_band_*` abduction work;
  - long band: `band_pull_apart`, `long_band_curl`, `long_band_lateral_raise`, `long_band_*_row`.

**2. Experienced gym user with `high_blood_pressure`.** 54 eligible.

- **Only one lower-body anchor** is eligible under this limit: `machine_hip_thrust`. Without the limit there are 8 (squats, deadlifts, leg press, hack squat, hip thrusts). Claude said so in its rationale. A moderate-load, low-strain lower anchor tagged as suitable for this limit would help, for example a belt squat or a pendulum/leg-press variant reviewed as low-strain. Restriction tags are yours. If the policy rules for the limit need to change, that's a planner decision, so raise it with Claude Code.
- Rear delts are a main target in only 1 session a week in both the template and Claude's plan. The planner can fix that, but a second rear-delt option that isn't a machine would give it room.

**3. Smaller notes**

- `bodyweight_bulgarian_split_squat` is the only home quad anchor. For a beginner, Claude chose `bodyweight_split_squat` for the first block. An easier anchor, such as a box squat to a chair, would help beginners.
- Cues and illustrations came through correctly for every exercise in both plans.

## How the planner uses the catalog

The planner never shows Claude's own text for an exercise. Claude returns
only ids and prescriptions. The app then looks up the name, cues, setup,
illustration and main muscles (`mainTargetsOf`: the reviewed primary targets
that are prime movers for the exercise's pattern) from the approved catalog.
So the new records' `patterns`, `primaryTargets`, `roles` and `equipment`
directly decide:

- which plans are possible;
- how weekly sets are counted;
- which muscles the red overlay paints.
