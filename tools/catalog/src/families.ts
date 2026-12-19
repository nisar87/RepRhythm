import type { EquipmentExpression, EquipmentId } from '@reprhythm/contracts';

/**
 * Coarse equipment families used for coverage totals and similarity groups.
 * Order matters: the first family whose ids appear in the expression wins,
 * so "barbell + bench" is barbell, "long band + door anchor" is long_band.
 */
export const EQUIPMENT_FAMILIES = [
  'barbell',
  'trap_bar',
  'ez_bar',
  'smith',
  'dumbbell',
  'kettlebell',
  'machine',
  'cable',
  'mini_band',
  'long_band',
  'suspension',
  'cardio_machine',
  'other_implement',
  'bodyweight',
] as const;
export type EquipmentFamily = (typeof EQUIPMENT_FAMILIES)[number];

const FAMILY_OF: Partial<Record<EquipmentId, EquipmentFamily>> = {
  barbell: 'barbell',
  trap_bar: 'trap_bar',
  ez_bar: 'ez_bar',
  smith_machine: 'smith',
  dumbbell: 'dumbbell',
  kettlebell: 'kettlebell',
  leg_press: 'machine',
  hack_squat: 'machine',
  leg_extension: 'machine',
  lying_leg_curl: 'machine',
  seated_leg_curl: 'machine',
  hip_thrust_machine: 'machine',
  hip_abduction_machine: 'machine',
  hip_adduction_machine: 'machine',
  glute_kickback_machine: 'machine',
  standing_calf_raise_machine: 'machine',
  seated_calf_raise_machine: 'machine',
  chest_press_machine: 'machine',
  incline_chest_press_machine: 'machine',
  pec_deck: 'machine',
  shoulder_press_machine: 'machine',
  lateral_raise_machine: 'machine',
  seated_row_machine: 'machine',
  chest_supported_row_machine: 'machine',
  assisted_pullup_machine: 'machine',
  ab_crunch_machine: 'machine',
  cable_station: 'cable',
  dual_cable_crossover: 'cable',
  lat_pulldown: 'cable',
  mini_loop_band: 'mini_band',
  long_loop_band: 'long_band',
  tube_band_handles: 'long_band',
  suspension_trainer: 'suspension',
  treadmill: 'cardio_machine',
  stationary_bike: 'cardio_machine',
  rowing_machine: 'cardio_machine',
  elliptical: 'cardio_machine',
  stair_climber: 'cardio_machine',
  medicine_ball: 'other_implement',
  stability_ball: 'other_implement',
  ab_wheel: 'other_implement',
  sled: 'other_implement',
  weight_plate: 'other_implement',
  landmine: 'other_implement',
  jump_rope: 'other_implement',
};

export function equipmentFamily(expr: EquipmentExpression): EquipmentFamily {
  const present = new Set<EquipmentFamily>();
  // Only the first (preferred) option of each group decides the family.
  for (const group of expr) {
    const f = group[0] ? FAMILY_OF[group[0]] : undefined;
    if (f) present.add(f);
  }
  for (const f of EQUIPMENT_FAMILIES) if (present.has(f)) return f;
  return 'bodyweight';
}

/** Short prefix for similarity groups. */
export const FAMILY_PREFIX: Record<EquipmentFamily, string> = {
  barbell: 'barbell',
  trap_bar: 'trap_bar',
  ez_bar: 'ez_bar',
  smith: 'smith',
  dumbbell: 'dumbbell',
  kettlebell: 'kettlebell',
  machine: 'machine',
  cable: 'cable',
  mini_band: 'mini_band',
  long_band: 'band',
  suspension: 'suspension',
  cardio_machine: 'cardio',
  other_implement: 'implement',
  bodyweight: 'bodyweight',
};

/** Equipment a typical home setup can plausibly hold (used for the coarse `settings` tag only). */
export const HOME_EQUIPMENT: ReadonlySet<EquipmentId> = new Set<EquipmentId>([
  'bodyweight',
  'floor_mat',
  'wall',
  'chair',
  'step_or_box',
  'flat_bench',
  'adjustable_bench',
  'mini_loop_band',
  'long_loop_band',
  'tube_band_handles',
  'door_anchor',
  'rated_anchor_point',
  'dumbbell',
  'kettlebell',
  'pullup_bar',
  'suspension_trainer',
  'medicine_ball',
  'stability_ball',
  'ab_wheel',
  'jump_rope',
]);
