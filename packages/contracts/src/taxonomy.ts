/**
 * Controlled vocabularies shared by the catalog, planner, API and app.
 * Adding a value is a reviewed change: every new equipment type is a
 * capability that needs supporting content (v0.2 §4.2).
 */
import { z } from 'zod';

export const EQUIPMENT = [
  // Bodyweight & household
  'bodyweight',
  'floor_mat',
  'wall',
  'chair',
  'step_or_box',
  'flat_bench',
  'adjustable_bench',
  // Bands
  'mini_loop_band',
  'long_loop_band',
  'tube_band_handles',
  'door_anchor',
  'rated_anchor_point',
  'ankle_cuff',
  // Free weights
  'dumbbell',
  'kettlebell',
  'barbell',
  'ez_bar',
  'trap_bar',
  'weight_plate',
  'squat_rack',
  'bench_press_station',
  'landmine',
  'preacher_bench',
  // Cable & machines
  'cable_station',
  'dual_cable_crossover',
  'smith_machine',
  'leg_press',
  'hack_squat',
  'leg_extension',
  'lying_leg_curl',
  'seated_leg_curl',
  'hip_thrust_machine',
  'hip_abduction_machine',
  'hip_adduction_machine',
  'glute_kickback_machine',
  'standing_calf_raise_machine',
  'seated_calf_raise_machine',
  'chest_press_machine',
  'incline_chest_press_machine',
  'pec_deck',
  'shoulder_press_machine',
  'lateral_raise_machine',
  'lat_pulldown',
  'seated_row_machine',
  'chest_supported_row_machine',
  'assisted_pullup_machine',
  'back_extension_bench',
  'ab_crunch_machine',
  // Stations & accessories
  'pullup_bar',
  'dip_station',
  'suspension_trainer',
  'medicine_ball',
  'stability_ball',
  'ab_wheel',
  'sled',
  // Cardio
  'treadmill',
  'stationary_bike',
  'rowing_machine',
  'elliptical',
  'stair_climber',
  'jump_rope',
] as const;
export const EquipmentId = z.enum(EQUIPMENT);
export type EquipmentId = z.infer<typeof EquipmentId>;

export const MOVEMENT_PATTERNS = [
  'squat',
  'hinge',
  'lunge',
  'step_up',
  'hip_extension',
  'hip_abduction',
  'hip_adduction',
  'knee_flexion',
  'knee_extension',
  'calf_raise',
  'horizontal_push',
  'vertical_push',
  'horizontal_pull',
  'vertical_pull',
  'elbow_flexion',
  'elbow_extension',
  'wrist_flexion',
  'wrist_extension',
  'shoulder_raise',
  'rear_delt',
  'shoulder_rotation',
  'scapular',
  'core_anti_extension',
  'core_flexion',
  'core_rotation',
  'core_anti_rotation',
  'core_lateral',
  'carry',
  'conditioning',
  'mobility',
] as const;
export const MovementPattern = z.enum(MOVEMENT_PATTERNS);
export type MovementPattern = z.infer<typeof MovementPattern>;

export const TARGETS = [
  'glutes',
  'glute_med',
  'quads',
  'hamstrings',
  'adductors',
  'calves',
  'chest',
  'upper_back',
  'lats',
  'lower_back',
  'traps',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'abs',
  'obliques',
  'hip_flexors',
  'cardio',
  'full_body',
] as const;
export const Target = z.enum(TARGETS);
export type Target = z.infer<typeof Target>;

export const ROLES = ['anchor', 'primary', 'secondary', 'accessory', 'warmup', 'conditioning'] as const;
export const Role = z.enum(ROLES);
export type Role = z.infer<typeof Role>;

/** Lower number = higher priority when a session must be shortened. */
export const ROLE_PRIORITY: Record<Role, number> = {
  anchor: 0,
  primary: 1,
  warmup: 2,
  secondary: 3,
  accessory: 4,
  conditioning: 5,
};

export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export const Level = z.enum(LEVELS);
export type Level = z.infer<typeof Level>;

export const EXPERIENCE = ['beginner', 'returning', 'intermediate', 'experienced'] as const;
export const Experience = z.enum(EXPERIENCE);
export type Experience = z.infer<typeof Experience>;

/**
 * Physical demands of an exercise. Restriction policies map a restriction
 * code to the demand tags it blocks. Exact mappings and thresholds are
 * pending appropriate review (v0.2 §6, user instruction).
 */
export const DEMAND_TAGS = [
  'high_impact',
  'jumping',
  'floor_transition',
  'lying_supine',
  'lying_prone',
  'kneeling',
  'head_below_heart',
  'overhead_loading',
  'spinal_axial_loading',
  'heavy_bracing',
  'breath_hold_risk',
  'deep_knee_flexion',
  'deep_hip_flexion',
  'wrist_extension_load',
  'grip_intensive',
  'balance_demanding',
  'noisy',
  'needs_space',
] as const;
export const DemandTag = z.enum(DEMAND_TAGS);
export type DemandTag = z.infer<typeof DemandTag>;

export const LOAD_TYPES = ['external_kg', 'machine_kg', 'assisted_kg', 'band_level', 'bodyweight', 'none'] as const;
export const LoadType = z.enum(LOAD_TYPES);
export type LoadType = z.infer<typeof LoadType>;

export const SETTINGS = ['gym', 'home'] as const;
export const Setting = z.enum(SETTINGS);
export type Setting = z.infer<typeof Setting>;

export const GOALS = ['muscle_gain', 'fat_loss', 'strength', 'maintenance'] as const;
export const Goal = z.enum(GOALS);
export type Goal = z.infer<typeof Goal>;

export const EFFORT_CODES = ['light', 'moderate', 'hard'] as const;
export const EffortCode = z.enum(EFFORT_CODES);
export type EffortCode = z.infer<typeof EffortCode>;

export const RESTRICTION_CODES = [
  'avoid_heavy_straining',
  'pain_injury',
  'high_blood_pressure',
  'blood_sugar',
  'no_jumping',
  'no_floor_work',
  'other',
] as const;
export const RestrictionCode = z.enum(RESTRICTION_CODES);
export type RestrictionCode = z.infer<typeof RestrictionCode>;

export const PROGRESSION_RULES = ['reps_then_load_v1', 'hold_v1', 'band_progression_v1', 'timed_progression_v1'] as const;
export const ProgressionRuleId = z.enum(PROGRESSION_RULES);
export type ProgressionRuleId = z.infer<typeof ProgressionRuleId>;
