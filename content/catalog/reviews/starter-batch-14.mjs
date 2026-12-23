/**
 * Starter batch 14: seven exercises an assistant could not find while planning (round 2, D-48):
 * incline barbell bench press, Smith incline press, single-arm cable pulldown, cable rear delt fly,
 * rope hammer curl, calf press on the leg press, barbell shrug. Drafted in src/batch14-records.py;
 * independent coach/physio review against approved siblings in catalog-r353.
 *
 * Review edits (made in the repo before approval):
 * - incline_barbell_bench_press, smith_machine_incline_press: lying_supine like every bench press;
 *   swaps outside their own pain group (bench_press_barbell); drawing lowers the bar to the upper chest.
 * - single_arm_cable_pulldown: seated only (kneeling would need the floor tag); cable drawn to the working hand.
 * - cable_rear_delt_fly: setup line under 120 characters.
 * - leg_press_calf_press: release the handles and set the stops; "bouncing out of the stretch" mistake.
 * Approved: all seven. Rejected: none.
 */
export const REVISED = [];

export const BATCH = [
  'incline_barbell_bench_press',
  'smith_machine_incline_press',
  'single_arm_cable_pulldown',
  'cable_rear_delt_fly',
  'rope_hammer_curl',
  'leg_press_calf_press',
  'barbell_shrug',
];

export const EDITS = {};
export const noteFor = () => 'Batch 14: independent coach/physio review; edits applied in the repo before approval.';
