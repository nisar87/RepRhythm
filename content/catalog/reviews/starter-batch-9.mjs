/**
 * Starter batch 9: the last pain-swap gaps after catalog r327. A pain report blocks the exercise's whole
 * similarity group, so some setups had one or no sound replacement:
 * - home, bands only: band overhead press pain left only the band incline press →
 *   Half-Kneeling Long-Band Angled Press (one arm, landmine-style, own group);
 * - calf raise pain blocked every calf raise → Seated Dumbbell Calf Raise, and the seated machine calf
 *   raise moves to a bent-knee group (seated_calf_raise) apart from the straight-knee raises;
 * - lateral raise pain blocked every raise → Side-Lying Dumbbell Lateral Raise (load greatest near the
 *   bottom, own group).
 *
 * New records (version 1): long_band_half_kneeling_angled_press, seated_dumbbell_calf_raise,
 * side_lying_dumbbell_lateral_raise. Revised (content changed in the repo): machine_seated_calf_raise.
 * Used by apply-review.mjs (BATCH_FILE=starter-batch-9.mjs).
 */
export const REVISED = ['machine_seated_calf_raise'];

export const BATCH = ['long_band_half_kneeling_angled_press', 'seated_dumbbell_calf_raise', 'side_lying_dumbbell_lateral_raise', 'machine_seated_calf_raise'];

export const EDITS = {};

export const NOTES = {
  long_band_half_kneeling_angled_press: 'New record; independent review. Sound landmine-style one-arm band press for a bands-only user after overhead press pain; overhead_loading as on the band incline press; the kneeling leg switches with the arm. Picture checked.',
  seated_dumbbell_calf_raise: 'New record; independent review. Bent-knee, soleus-weighted calf raise with no load on the shoulders; floor option for a shorter range. Picture redrawn so the rise reads as an ankle movement.',
  side_lying_dumbbell_lateral_raise: 'New record; independent review. Strict one-arm side-delt raise whose load is greatest near the bottom; no rear-delt credit; increment 2 like other dumbbell records. Picture checked.',
  machine_seated_calf_raise: 'Revised: similarity group calf_raise → seated_calf_raise (bent-knee raises form their own group); home dumbbell twin added as a substitute.',
};
export const noteFor = (id) => NOTES[id] ?? 'Checked. No issues.';
