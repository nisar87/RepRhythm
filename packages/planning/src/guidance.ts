/**
 * Reviewed, versioned training guidance given to the program designer
 * (Claude) and cited back in its rationale. Each rule names its source so a
 * meaningful difference from the template can be traced to evidence.
 *
 * Change a rule → bump GUIDANCE_VERSION and note it in docs/decisions.md.
 * Restrictions are not here: they are enforced by policy before Claude sees
 * the exercise shortlist, and Claude must not add medical advice.
 */
export const GUIDANCE_VERSION = 'guidance-2026-12-22';

export interface GuidanceRule {
  id: string;
  rule: string;
  /** Short citation for the app, e.g. "Refalo 2023". */
  cite: string;
  source: string;
}

export const TRAINING_GUIDANCE: readonly GuidanceRule[] = [
  {
    id: 'G-START',
    cite: 'ACSM 2026',
    rule: 'Consistent participation matters more than any single variable; machines, free weights, bands and bodyweight all work. Choose what the person can do safely and repeat.',
    source: 'ACSM Position Stand 2026, Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults (overview of 137 reviews), Med Sci Sports Exerc',
  },
  {
    id: 'G-FREQ',
    cite: 'Schoenfeld 2016',
    rule: 'Train each major muscle group at least twice a week when the schedule allows.',
    source: 'Schoenfeld, Ogborn & Krieger 2016, Sports Med 46:1689 (training frequency meta-analysis); ACSM 2026',
  },
  {
    id: 'G-DOSE',
    cite: 'Schoenfeld 2017',
    rule: 'For muscle gain aim for about 10 or more hard sets per muscle per week; more sets give diminishing returns, and very high volumes (over ~20–24 per muscle) add fatigue and session time for little extra gain.',
    source: 'Schoenfeld, Ogborn & Krieger 2017, J Sports Sci 35:1073 (weekly sets dose-response); ACSM 2026',
  },
  {
    id: 'G-FRACT',
    cite: 'Pelland 2024',
    rule: 'Count a set fully for its prime mover and about half for muscles that only assist (a press for the triceps, a row for the biceps).',
    source: 'Pelland et al. 2024, resistance-training dose-response meta-regressions (fractional volume counting), SportRxiv',
  },
  {
    id: 'G-LOAD',
    cite: 'Schoenfeld 2017 (load)',
    rule: 'Muscle grows across a wide load range when sets are hard; strength benefits most from heavier loads (about 3–8 reps, ~80% 1RM) for 2–3+ sets.',
    source: 'Schoenfeld, Grgic, Ogborn & Krieger 2017, J Strength Cond Res 31:3508 (low vs high load); ACSM 2026',
  },
  {
    id: 'G-RIR',
    cite: 'Refalo 2023',
    rule: 'Stop most sets 1–3 reps short of failure (beginners 2–3). Failure is not needed and adds fatigue.',
    source: 'Refalo et al. 2023, Sports Med 53:649 (proximity to failure meta-analysis); ACSM 2026',
  },
  {
    id: 'G-REST',
    cite: 'Singer 2024',
    rule: 'Rest more than 60 s between sets for muscle gain; about 2–3 min on heavy compound lifts, 60–90 s on single-joint accessories.',
    source: 'Singer et al. 2024, Front Sports Act Living 6:1429789 (rest interval meta-analysis); Schoenfeld et al. 2016, J Strength Cond Res 30:1805',
  },
  {
    id: 'G-ANCHOR',
    cite: 'Kassiano 2022',
    rule: 'Keep 1–2 anchor lifts per session stable through the block so progress can be measured; vary accessories modestly to reach muscles from different angles.',
    source: 'Kassiano et al. 2022, J Strength Cond Res (exercise variation and hypertrophy, systematic review)',
  },
  {
    id: 'G-DELOAD',
    cite: 'Bell 2022',
    rule: 'End a 4–6 week block with a lighter week (fewer sets, more reps in reserve) when training is hard and frequent.',
    source: 'Bell et al. 2022, Sports Med Open (deloading in strength and physique sports: Delphi consensus)',
  },
  {
    id: 'G-NOVICE',
    cite: 'ACSM 2026 (beginners)',
    rule: 'Beginners: full-body or simple splits, 2–3 sets of 8–15 reps on easy-to-learn movements, progress reps before load.',
    source: 'ACSM 2026; ACSM 2009 progression models position stand, Med Sci Sports Exerc 41:687',
  },
  {
    id: 'G-BANDS',
    cite: 'Lopes 2019',
    rule: 'Elastic bands give strength gains similar to conventional weights; at home, band and bodyweight work can fill every pattern.',
    source: 'Lopes et al. 2019, SAGE Open Med 7 (elastic vs conventional resistance meta-analysis; corrected 2020)',
  },
  {
    id: 'G-PRIORITY',
    cite: 'RepRhythm D-21',
    rule: 'A priority muscle gets about 30–50% more direct weekly sets than a balanced week, spread over 2+ sessions, without taking sets or frequency from other muscles. When session time is full, keep the week balanced.',
    source: 'RepRhythm decision D-21/D-22, applying G-DOSE and G-FREQ',
  },
  {
    id: 'G-FATLOSS',
    cite: 'ACSM 2026 (fat loss); Donnelly et al. 2009',
    rule: 'When fat loss is a goal, keep the strength work and add conditioning rather than replacing lifting. Scale the aerobic dose to how much fat there is to lose: about 150–250 min a week of moderate activity for modest loss, reached with session cardio plus walks; low-impact options for people carrying extra weight.',
    source: 'ACSM 2026; Donnelly JE et al. 2009, ACSM position stand on weight loss, Med Sci Sports Exerc 41:459–471',
  },
  {
    id: 'G-SWAP',
    cite: 'Kassiano 2022; Fonseca 2014',
    rule: 'A replacement should keep the movement pattern and load the same prime mover through a similar range of motion. Different exercises for the same muscle give similar growth when sets and effort are matched, so the closest match keeps the session doing its job.',
    source: 'Kassiano et al. 2022, J Strength Cond Res (exercise variation, systematic review); Fonseca et al. 2014, J Strength Cond Res 28:3085 (varied vs constant exercise selection)',
  },
  {
    id: 'G-STABLE',
    cite: 'Haugen 2023',
    rule: 'Machines and free weights build muscle about equally; a machine or supported version is a fair swap and is easier to set up and to push close to failure safely, while strength is most specific to the implement trained.',
    source: 'Haugen et al. 2023, BMC Sports Sci Med Rehabil 15:103 (free-weight vs machine training meta-analysis)',
  },
  {
    id: 'G-ROM',
    cite: 'Schoenfeld & Grgic 2020',
    rule: 'Train through a full range of motion, especially the lengthened (stretched) part; a swap that shortens the range trains the muscle less.',
    source: 'Schoenfeld & Grgic 2020, SAGE Open Med 8 (range of motion and muscle development, systematic review)',
  },
  {
    id: 'G-PROG',
    cite: 'Plotkin 2022',
    rule: 'Progress by adding reps within the target range, then add the smallest load step once every set reaches the top of the range; adding reps or load give similar muscle gains.',
    source: 'Plotkin et al. 2022, PeerJ 10:e14142 (load vs repetition progression); ACSM 2009 progression models, Med Sci Sports Exerc 41:687',
  },
  {
    id: 'G-AUTO',
    cite: 'Helms 2016',
    rule: 'Adjust the load to how hard sets feel (reps in reserve): if sets are harder than intended, hold or reduce; if clearly easier, progress sooner.',
    source: 'Helms et al. 2016, Strength Cond J 38(4):42 (RIR-based RPE scale); Zourdos et al. 2016, J Strength Cond Res 30:267',
  },
  {
    id: 'G-STALL',
    cite: 'Bell 2022; Kassiano 2022',
    rule: 'When an exercise stalls for about three sessions, step back about 5–10% and rebuild, or make each rep harder another way (tempo, range), rather than forcing more load.',
    source: 'Bell et al. 2022, Sports Med Open (deloading Delphi consensus); Kassiano et al. 2022 (exercise variation); ACSM 2009 progression models',
  },
];

export const GUIDANCE_IDS = TRAINING_GUIDANCE.map((g) => g.id);
