# Starter catalog coverage audit

Baseline: `4b2940d`, published staging inventory documented in [starter batch 1](starter-batch-1.md). The repository contains 129 starter variants before this change. The staging approval list covers 67 of those. Imported and draft records do not count as available exercises.

## First review batch

| Scenario | Candidate | What it adds |
|---|---|---|
| Wall-only horizontal push | Wall Push-Up | Dedicated wall equipment, matching original pose, and a standing regression for push-up slots. The incline push-up record now matches its flat-bench illustration. |
| Home beginner squat with a chair | Chair Sit-to-Stand | A chair-height start and finish with no floor transition. This complements the existing free squat. |
| Home calf work, no step | Supported Single-Leg Calf Raise | A supported progression on level ground with unilateral logging. |

Form references: [NHS strength exercises](https://www.nhs.uk/live-well/exercise/strength-exercises/) for the wall press and sit-to-stand and [VA single-leg heel raise](https://www.veteranshealthlibrary.va.gov/rehab/physicaltherapy/footankle/3%2C89909) for the balance-supported calf raise. Cues are written for RepRhythm, and the pose pairs are rendered by the existing mannequin engine.

The new records are drafts. Review the exercises and exact setup before approval. Existing staging records with human review decisions require a reviewed update for the changed swap edges, incline equipment restriction, and bilateral calf illustration because the catalog uploader preserves those decisions.

## Remaining gaps

- **Home horizontal pull:** The existing long-band bent-over row is the only match in the unanchored long-band coverage scenario. Its approval and a mechanically distinct reviewed option are separate tasks.
- **Home vertical pull:** The starter batch has no loadable vertical pull for a mini-loop-only or no-equipment kit. Prone T/Y raises provide upper-back or shoulder accessory work. The home program should identify the equipment gap where a true vertical pull is needed.
- **Long-band accessories:** The coverage report shows one unanchored variation each for biceps and side delts. Add distinct, illustrated variations if they improve coverage or substitution choice.
- **Gym isolation swap:** Leg extension and the two leg curl variants can run out of alternate eligible exercises when a partner is already in the session. Check available equipment, role and movement match before extending these swap edges.
- **Review backlog:** Existing home variations that already cover a scenario should be reviewed before generating more names for the same movement. Keep machine, anchor, and support requirements explicit in the record and its picture.

Re-run catalog coverage using current staging approvals after review. The three drafts add review candidates. Their inclusion in source does not make them available for prescription.
