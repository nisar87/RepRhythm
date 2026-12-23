# Coach panels

Independent "coach" reviews used to tune the plan rules without calling an API at run time (D-42, D-43).
Each folder holds the profiles, the coaches' own plans (written without seeing the app's code), and the scripts
that compare the app's plans with theirs.

- `general/`: 20 profiles across goals, experience, days, kits and limits; three coach panels (A+B, C).
- `age-body/`: 12 profiles that differ by age, height and weight; two coach panels.

Scoring (`compare2.py` → `agree`): weekly sets per major muscle, training frequency, movement patterns,
reps, reps in reserve, session size and focus areas, 0–100. Results on 2026-12-23: the app agrees with the coaches
about 89 (general) and 88 (age-body); the coaches agree with each other about 94, which is the practical ceiling.

To re-run: copy `export.test.ts` into `packages/planning/test/`, point its `D` path at the folder, run it with
vitest to write `app.json`, then run `python3 tri.py` (`-v` for per-muscle detail) in the folder.
The scripts expect the files side by side; paths at the top of each script may need adjusting.
