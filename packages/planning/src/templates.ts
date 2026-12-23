/**
 * Reviewed program templates. Used (a) before/without Claude, (b) as the
 * fallback during outages or exhausted budget, (c) as the starting structure
 * Claude customises. Templates name movement intents, not fixed exercises,
 * and resolve against the current approved catalog for each venue.
 */
import type {
  EffortCode,
  Exercise,
  Experience,
  Goal,
  MovementPattern,
  ProgramBody,
  ProgramItem,
  ProgramSlot,
  ProgressionRuleId,
  Role,
  Target,
} from '@reprhythm/contracts';
import { isEligible, lighterStandIn, type CatalogView, type PlanningContext } from './eligibility.js';
import { GENERIC_WARMUP_SECONDS, itemSeconds } from './duration.js';
import { cardioDose, lowImpactContext, type StartingPointChoice } from './cardio.js';
import { MAJOR_MUSCLES, PRIORITY_AREAS, muscleContribution, areaKey, priorityAreas, weeklyCoverage, sessionRepeats, weeklyCeiling, type AreaAddon, type MuscleDose, type PriorityArea } from './priority.js';

export const TEMPLATE_VERSION = 'templates-v10';

interface TemplateItem {
  role: Role;
  pattern: MovementPattern;
  targets: Target[];
  prefer?: { gym?: string[]; home?: string[] };
  /** Only exercises the "No jumping" filter allows (fat-loss cardio for extra weight). */
  lowImpact?: boolean;
}
interface TemplateSlot {
  slotCode: string;
  title: string;
  focus: ProgramSlot['focus'];
  items: TemplateItem[];
}

const T = (role: Role, pattern: MovementPattern, targets: Target[], gym?: string[], home?: string[]): TemplateItem => ({
  role,
  pattern,
  targets,
  prefer: { gym, home },
});

const SLOTS: Record<string, TemplateSlot> = {
  FULL_A: {
    slotCode: 'FULL_A', title: 'Full body A', focus: 'full_body',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['barbell_back_squat', 'machine_hack_squat', 'leg_press', 'goblet_squat'], ['goblet_squat', 'mini_band_squat', 'bodyweight_squat']),
      T('primary', 'horizontal_push', ['chest', 'triceps'], ['flat_dumbbell_press', 'machine_chest_press', 'barbell_bench_press'], ['flat_dumbbell_press', 'dumbbell_floor_press', 'push_up', 'incline_push_up']),
      T('primary', 'vertical_pull', ['lats', 'biceps'], ['wide_grip_lat_pulldown', 'machine_assisted_pull_up'], ['pull_up', 'chin_up', 'long_band_anchored_row', 'one_arm_dumbbell_row', 'long_band_bent_over_row']),
      T('secondary', 'hip_extension', ['glutes', 'hamstrings'], ['machine_hip_thrust', 'barbell_hip_thrust'], ['mini_band_glute_bridge']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['dumbbell_lateral_raise', 'cable_lateral_raise']),
      T('accessory', 'core_anti_extension', ['abs'], ['dead_bug', 'front_plank'], ['dead_bug', 'front_plank']),
    ],
  },
  FULL_B: {
    slotCode: 'FULL_B', title: 'Full body B', focus: 'full_body',
    items: [
      T('anchor', 'hinge', ['hamstrings', 'glutes'], ['dumbbell_romanian_deadlift', 'barbell_romanian_deadlift'], ['long_band_romanian_deadlift', 'bodyweight_single_leg_rdl']),
      T('primary', 'vertical_push', ['front_delts', 'triceps'], ['seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['seated_dumbbell_shoulder_press', 'standing_dumbbell_shoulder_press', 'pike_push_up']),
      T('primary', 'horizontal_pull', ['upper_back', 'lats'], ['seated_cable_row', 'machine_chest_supported_row', 'one_arm_dumbbell_row'], ['long_band_bent_over_row', 'long_band_anchored_row']),
      T('secondary', 'lunge', ['quads', 'glutes'], ['dumbbell_reverse_lunge', 'dumbbell_bulgarian_split_squat'], ['dumbbell_reverse_lunge', 'dumbbell_bulgarian_split_squat', 'bodyweight_reverse_lunge', 'bodyweight_split_squat']),
      T('accessory', 'rear_delt', ['rear_delts', 'upper_back'], ['face_pull', 'machine_rear_delt_fly'], ['band_pull_apart', 'prone_t_raise']),
      T('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_curl', 'cable_curl'], ['long_band_curl']),
      T('accessory', 'core_anti_rotation', ['obliques', 'abs'], ['pallof_press'], ['side_plank']),
    ],
  },
  FULL_C: {
    slotCode: 'FULL_C', title: 'Full body C', focus: 'full_body',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['leg_press', 'machine_hack_squat', 'goblet_squat'], ['goblet_squat', 'mini_band_squat', 'bodyweight_squat']),
      T('primary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'machine_incline_chest_press'], ['incline_dumbbell_press', 'flat_dumbbell_press', 'dumbbell_floor_press', 'push_up']),
      T('primary', 'vertical_pull', ['lats'], ['wide_grip_lat_pulldown', 'pull_up'], ['chin_up', 'pull_up', 'long_band_bent_over_row', 'long_band_anchored_row', 'incline_dumbbell_row', 'bent_over_dumbbell_row']),
      T('secondary', 'knee_flexion', ['hamstrings'], ['seated_leg_curl', 'lying_leg_curl'], ['mini_band_prone_leg_curl', 'mini_band_standing_leg_curl']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown'], ['close_grip_push_up']),
      T('accessory', 'elbow_flexion', ['biceps'], ['cable_curl', 'dumbbell_hammer_curl'], ['long_band_curl']),
      // Side delts over calves: a full-body week otherwise has one lateral raise (D-40).
      T('accessory', 'shoulder_raise', ['side_delts'], ['cable_lateral_raise', 'dumbbell_lateral_raise'], ['long_band_lateral_raise', 'dumbbell_lateral_raise']),
    ],
  },
  UPPER_A: {
    slotCode: 'UPPER_A', title: 'Upper A', focus: 'upper',
    items: [
      T('anchor', 'horizontal_push', ['chest', 'triceps'], ['flat_dumbbell_press', 'barbell_bench_press', 'machine_chest_press'], ['flat_dumbbell_press', 'dumbbell_floor_press', 'push_up', 'incline_push_up']),
      T('primary', 'vertical_pull', ['lats', 'biceps'], ['wide_grip_lat_pulldown', 'pull_up', 'machine_assisted_pull_up'], ['pull_up', 'chin_up', 'long_band_anchored_row', 'band_pull_apart']),
      T('secondary', 'vertical_push', ['front_delts'], ['seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['seated_dumbbell_shoulder_press', 'standing_dumbbell_shoulder_press', 'pike_push_up']),
      T('secondary', 'horizontal_pull', ['upper_back'], ['seated_cable_row', 'one_arm_dumbbell_row'], ['one_arm_dumbbell_row', 'bent_over_dumbbell_row', 'long_band_bent_over_row', 'long_band_anchored_row']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['dumbbell_lateral_raise', 'cable_lateral_raise']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown', 'overhead_cable_triceps_extension'], ['dumbbell_overhead_triceps_extension', 'long_band_overhead_triceps_extension', 'close_grip_push_up']),
      T('accessory', 'elbow_flexion', ['biceps'], ['cable_curl', 'dumbbell_curl'], ['dumbbell_curl', 'long_band_curl']),
    ],
  },
  UPPER_B: {
    slotCode: 'UPPER_B', title: 'Upper B', focus: 'upper',
    items: [
      T('anchor', 'horizontal_pull', ['upper_back', 'lats'], ['machine_chest_supported_row', 'seated_cable_row', 'one_arm_dumbbell_row'], ['incline_dumbbell_row', 'one_arm_dumbbell_row', 'bent_over_dumbbell_row', 'long_band_bent_over_row', 'long_band_anchored_row']),
      T('primary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'machine_incline_chest_press'], ['incline_dumbbell_press', 'dumbbell_floor_press', 'push_up']),
      T('secondary', 'vertical_pull', ['lats'], ['wide_grip_lat_pulldown', 'pull_up'], ['chin_up', 'pull_up']),
      T('accessory', 'horizontal_push', ['chest'], ['cable_fly', 'machine_pec_deck_fly'], ['incline_push_up']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['cable_lateral_raise', 'dumbbell_lateral_raise'], ['long_band_lateral_raise']),
      T('accessory', 'rear_delt', ['rear_delts'], ['machine_rear_delt_fly', 'face_pull'], ['dumbbell_rear_delt_fly', 'band_pull_apart']),
      T('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_curl', 'cable_curl', 'dumbbell_hammer_curl'], ['dumbbell_hammer_curl', 'long_band_curl']),
      T('accessory', 'core_anti_extension', ['abs'], ['cable_crunch', 'dead_bug'], ['dead_bug']),
    ],
  },
  LOWER_A: {
    slotCode: 'LOWER_A', title: 'Lower A', focus: 'lower',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['barbell_back_squat', 'machine_hack_squat', 'leg_press', 'goblet_squat'], ['goblet_squat', 'mini_band_squat', 'bodyweight_squat']),
      T('primary', 'hinge', ['hamstrings', 'glutes'], ['dumbbell_romanian_deadlift', 'barbell_romanian_deadlift'], ['dumbbell_romanian_deadlift', 'bodyweight_single_leg_rdl', 'long_band_romanian_deadlift']),
      T('secondary', 'lunge', ['quads', 'glutes'], ['dumbbell_reverse_lunge', 'dumbbell_bulgarian_split_squat'], ['dumbbell_reverse_lunge', 'dumbbell_bulgarian_split_squat', 'bodyweight_reverse_lunge', 'bodyweight_split_squat']),
      T('accessory', 'knee_flexion', ['hamstrings'], ['seated_leg_curl', 'lying_leg_curl']),
      T('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise'], ['bodyweight_calf_raise']),
      T('accessory', 'core_anti_extension', ['abs'], ['dead_bug', 'front_plank'], ['dead_bug', 'front_plank']),
    ],
  },
  LOWER_B: {
    slotCode: 'LOWER_B', title: 'Lower B', focus: 'glutes_lower',
    items: [
      T('anchor', 'hip_extension', ['glutes'], ['machine_hip_thrust', 'barbell_hip_thrust'], ['dumbbell_bench_hip_thrust', 'kettlebell_bench_hip_thrust', 'dumbbell_floor_glute_bridge', 'kettlebell_floor_glute_bridge', 'mini_band_hip_thrust', 'mini_band_glute_bridge']),
      T('primary', 'squat', ['quads', 'glutes'], ['leg_press', 'machine_hack_squat', 'goblet_squat'], ['goblet_squat', 'kettlebell_goblet_squat', 'dumbbell_bulgarian_split_squat', 'mini_band_sumo_squat', 'mini_band_squat']),
      T('secondary', 'knee_extension', ['quads'], ['leg_extension']),
      T('secondary', 'knee_flexion', ['hamstrings'], ['lying_leg_curl', 'seated_leg_curl']),
      T('accessory', 'hip_abduction', ['glute_med'], ['machine_hip_abduction'], ['mini_band_lateral_walk', 'mini_band_clamshell']),
      T('accessory', 'core_anti_rotation', ['obliques'], ['pallof_press'], ['side_plank']),
    ],
  },
  PUSH: {
    slotCode: 'PUSH', title: 'Push', focus: 'push',
    items: [
      T('anchor', 'horizontal_push', ['chest', 'triceps'], ['barbell_bench_press', 'flat_dumbbell_press', 'machine_chest_press'], ['flat_dumbbell_press', 'dumbbell_floor_press', 'long_band_push_up', 'push_up']),
      T('primary', 'vertical_push', ['front_delts'], ['seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['seated_dumbbell_shoulder_press', 'standing_dumbbell_shoulder_press', 'pike_push_up', 'long_band_overhead_press']),
      T('secondary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'cable_fly', 'machine_pec_deck_fly'], ['incline_dumbbell_press', 'incline_push_up', 'push_up']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['cable_lateral_raise', 'dumbbell_lateral_raise'], ['long_band_lateral_raise']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown', 'overhead_cable_triceps_extension'], ['dumbbell_overhead_triceps_extension', 'close_grip_push_up', 'long_band_overhead_triceps_extension']),
    ],
  },
  PULL: {
    slotCode: 'PULL', title: 'Pull', focus: 'pull',
    items: [
      T('anchor', 'vertical_pull', ['lats'], ['pull_up', 'wide_grip_lat_pulldown', 'machine_assisted_pull_up'], ['pull_up', 'chin_up', 'long_band_anchored_row', 'long_band_bent_over_row']),
      T('primary', 'horizontal_pull', ['upper_back'], ['machine_chest_supported_row', 'seated_cable_row'], ['incline_dumbbell_row', 'bent_over_dumbbell_row', 'long_band_bent_over_row', 'long_band_anchored_row']),
      T('secondary', 'horizontal_pull', ['lats'], ['one_arm_dumbbell_row', 'seated_cable_row'], ['one_arm_dumbbell_row', 'bent_over_dumbbell_row', 'long_band_anchored_row', 'long_band_bent_over_row']),
      T('accessory', 'rear_delt', ['rear_delts'], ['face_pull', 'machine_rear_delt_fly'], ['dumbbell_rear_delt_fly', 'band_pull_apart']),
      T('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_hammer_curl', 'cable_curl', 'dumbbell_curl'], ['dumbbell_hammer_curl', 'dumbbell_curl', 'long_band_curl']),
    ],
  },
  LEGS: {
    slotCode: 'LEGS', title: 'Legs', focus: 'legs',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['machine_hack_squat', 'leg_press', 'barbell_back_squat', 'dumbbell_bulgarian_split_squat'], ['goblet_squat', 'mini_band_squat', 'bodyweight_split_squat']),
      T('primary', 'hinge', ['hamstrings', 'glutes'], ['barbell_romanian_deadlift', 'dumbbell_romanian_deadlift'], ['dumbbell_romanian_deadlift', 'single_leg_dumbbell_rdl', 'long_band_romanian_deadlift', 'bodyweight_single_leg_rdl']),
      T('secondary', 'knee_extension', ['quads'], ['leg_extension'], ['seated_unloaded_knee_extension']),
      T('accessory', 'knee_flexion', ['hamstrings'], ['seated_leg_curl'], ['mini_band_prone_leg_curl', 'mini_band_standing_leg_curl']),
      T('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise', 'machine_seated_calf_raise']),
    ],
  },
  // Strength (D-41): the week is built around the barbell squat, bench, deadlift and overhead
  // press, each heavy once a week, with rows on both upper days (specificity; NSCA).
  STR_UPPER_A: {
    slotCode: 'STR_UPPER_A', title: 'Upper A', focus: 'upper',
    items: [
      T('anchor', 'horizontal_push', ['chest', 'triceps'], ['barbell_bench_press', 'flat_dumbbell_press', 'machine_chest_press'], ['flat_dumbbell_press', 'dumbbell_floor_press', 'push_up']),
      T('primary', 'horizontal_pull', ['upper_back', 'lats'], ['barbell_bent_over_row', 'machine_chest_supported_row', 'seated_cable_row'], ['one_arm_dumbbell_row', 'bent_over_dumbbell_row', 'long_band_bent_over_row']),
      T('secondary', 'vertical_push', ['front_delts'], ['barbell_overhead_press', 'seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['standing_dumbbell_shoulder_press', 'seated_dumbbell_shoulder_press', 'pike_push_up']),
      T('secondary', 'vertical_pull', ['lats'], ['pull_up', 'wide_grip_lat_pulldown', 'machine_assisted_pull_up'], ['pull_up', 'chin_up', 'long_band_anchored_row']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown', 'overhead_cable_triceps_extension'], ['dumbbell_overhead_triceps_extension', 'close_grip_push_up']),
    ],
  },
  STR_LOWER_A: {
    slotCode: 'STR_LOWER_A', title: 'Lower A', focus: 'lower',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['barbell_back_squat', 'machine_hack_squat', 'leg_press'], ['goblet_squat', 'dumbbell_bulgarian_split_squat', 'bodyweight_squat']),
      T('primary', 'hinge', ['hamstrings', 'glutes'], ['barbell_romanian_deadlift', 'dumbbell_romanian_deadlift'], ['dumbbell_romanian_deadlift', 'single_leg_dumbbell_rdl', 'long_band_romanian_deadlift', 'bodyweight_single_leg_rdl']),
      T('secondary', 'lunge', ['quads', 'glutes'], ['dumbbell_bulgarian_split_squat', 'dumbbell_reverse_lunge'], ['dumbbell_bulgarian_split_squat', 'dumbbell_reverse_lunge', 'bodyweight_reverse_lunge']),
      T('accessory', 'knee_flexion', ['hamstrings'], ['lying_leg_curl', 'seated_leg_curl'], ['mini_band_prone_leg_curl', 'mini_band_standing_leg_curl']),
      T('accessory', 'core_anti_extension', ['abs'], ['ab_wheel_rollout', 'dead_bug', 'front_plank'], ['dead_bug', 'front_plank']),
    ],
  },
  STR_UPPER_B: {
    slotCode: 'STR_UPPER_B', title: 'Upper B', focus: 'upper',
    items: [
      T('anchor', 'vertical_push', ['front_delts', 'triceps'], ['barbell_overhead_press', 'seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['seated_dumbbell_shoulder_press', 'standing_dumbbell_shoulder_press', 'pike_push_up', 'long_band_overhead_press']),
      T('primary', 'horizontal_push', ['chest', 'triceps'], ['close_grip_bench_press', 'incline_dumbbell_press', 'machine_incline_chest_press'], ['incline_dumbbell_press', 'dumbbell_floor_press', 'push_up']),
      T('secondary', 'horizontal_pull', ['upper_back'], ['machine_chest_supported_row', 'seated_cable_row', 'one_arm_dumbbell_row'], ['incline_dumbbell_row', 'one_arm_dumbbell_row', 'bent_over_dumbbell_row', 'long_band_bent_over_row']),
      T('secondary', 'vertical_pull', ['lats'], ['wide_grip_lat_pulldown', 'close_grip_lat_pulldown', 'pull_up'], ['chin_up', 'pull_up', 'long_band_anchored_row']),
      T('accessory', 'rear_delt', ['rear_delts'], ['face_pull', 'machine_rear_delt_fly'], ['dumbbell_rear_delt_fly', 'band_pull_apart']),
    ],
  },
  STR_LOWER_B: {
    slotCode: 'STR_LOWER_B', title: 'Lower B', focus: 'lower',
    items: [
      T('anchor', 'hinge', ['hamstrings', 'glutes'], ['barbell_deadlift', 'trap_bar_deadlift', 'barbell_romanian_deadlift'], ['dumbbell_romanian_deadlift', 'single_leg_dumbbell_rdl', 'long_band_romanian_deadlift']),
      T('primary', 'squat', ['quads', 'glutes'], ['leg_press', 'machine_hack_squat', 'goblet_squat'], ['goblet_squat', 'dumbbell_bulgarian_split_squat', 'bodyweight_squat']),
      T('secondary', 'hip_extension', ['glutes'], ['barbell_hip_thrust', 'machine_hip_thrust', 'back_extension'], ['mini_band_hip_thrust', 'single_leg_glute_bridge', 'mini_band_glute_bridge']),
      T('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise', 'machine_seated_calf_raise'], ['bodyweight_calf_raise']),
      T('accessory', 'core_anti_rotation', ['obliques'], ['pallof_press'], ['side_plank']),
    ],
  },
};

export const TEMPLATES: Record<string, string[]> = {
  full_body_2: ['FULL_A', 'FULL_B'],
  full_body_3: ['FULL_A', 'FULL_B', 'FULL_C'],
  upper_lower_4: ['UPPER_A', 'LOWER_A', 'UPPER_B', 'LOWER_B'],
  hybrid_5: ['UPPER_A', 'LOWER_A', 'PUSH', 'PULL', 'LEGS'],
  // Six days: upper muscles three times, legs twice, as push/pull/legs twice would (D-41).
  hybrid_6: ['UPPER_A', 'LOWER_A', 'PUSH', 'PULL', 'LEGS', 'UPPER_B'],
  strength_ul_4: ['STR_UPPER_A', 'STR_LOWER_A', 'STR_UPPER_B', 'STR_LOWER_B'],
};

/**
 * Upper days need upper-body movements. A kit that allows fewer than two of the press and
 * pull movements (bodyweight with no floor work: only a wall push-up) cannot build them,
 * so the week is full body instead, as the reviewing coaches wrote it (D-42).
 */
export function upperKitThin(ctx: PlanningContext | null, catalog: CatalogView): boolean {
  if (!ctx) return false;
  const upper: MovementPattern[] = ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'];
  return upper.filter((pt) => catalog.all().some((e) => e.patterns.includes(pt) && e.execution.mode === 'reps' && (e.roles.includes('primary') || e.roles.includes('secondary') || e.roles.includes('anchor')) && isEligible(e, ctx))).length < 2;
}

export function chooseTemplate(daysPerWeek: number, experience: Experience, primaryGoal?: Goal, thinUpper = false): string {
  if (thinUpper) return daysPerWeek <= 2 ? 'full_body_2' : 'full_body_3';
  if (daysPerWeek === 4 && primaryGoal === 'strength') return 'strength_ul_4';
  if (daysPerWeek <= 2) return 'full_body_2';
  if (daysPerWeek === 3) return 'full_body_3';
  // Four days is an upper/lower split at every level (ACSM progression models; D-41).
  if (daysPerWeek === 4) return 'upper_lower_4';
  if (experience === 'beginner') return 'upper_lower_4';
  if (daysPerWeek === 5) return 'hybrid_5';
  return 'hybrid_6';
}

interface Scheme {
  sets: number;
  repsMin: number;
  repsMax: number;
  rir: number;
  rest: number;
  effort: EffortCode;
}

/** Template defaults by experience and role. Not restriction thresholds (those stay pending review). */
export function schemeFor(role: Role, experience: Experience, goal: Goal): Scheme {
  const novice = experience === 'beginner' || experience === 'returning';
  const rirBase = experience === 'beginner' ? 3 : experience === 'returning' ? 2 : 2;
  // Strength (ACSM 2026; Lopez 2021; Currier 2023): heavy main lifts at about 80%+ of max for
  // 3-6 reps with long rests; supporting work moderate, kept short of failure so the main
  // lifts stay fresh. Novices still learn the lifts at 8-12 (ACSM 2009), below.
  if (goal === 'strength' && !novice) {
    switch (role) {
      case 'anchor': return experience === 'experienced'
        ? { sets: 5, repsMin: 3, repsMax: 5, rir: 2, rest: 240, effort: 'hard' }
        : { sets: 4, repsMin: 4, repsMax: 6, rir: 2, rest: 210, effort: 'hard' };
      case 'primary': return { sets: 3, repsMin: 5, repsMax: 8, rir: 2, rest: 150, effort: 'hard' };
      case 'secondary': return { sets: 3, repsMin: 8, repsMax: 10, rir: 2, rest: 120, effort: 'moderate' };
      default: return { sets: 2, repsMin: 10, repsMax: 12, rir: 2, rest: 75, effort: 'moderate' };
    }
  }
  // Maintenance / general fitness: 4-10 weekly sets per muscle is enough (Bickel 2011; Spiering
  // 2021), so smaller lifts take 2 sets and nothing goes closer than 2 reps from failure.
  if (goal === 'maintenance' && !novice && role !== 'anchor' && role !== 'primary') {
    return role === 'secondary'
      ? { sets: 2, repsMin: 10, repsMax: 12, rir: 2, rest: 90, effort: 'moderate' }
      : { sets: 2, repsMin: 12, repsMax: 15, rir: 2, rest: 60, effort: 'moderate' };
  }
  switch (role) {
    case 'anchor':
      if (novice) return { sets: 3, repsMin: 8, repsMax: 12, rir: rirBase, rest: 120, effort: 'moderate' };
      return { sets: experience === 'experienced' ? 4 : 3, repsMin: 6, repsMax: 10, rir: 2, rest: 150, effort: 'hard' };
    case 'primary':
      return novice
        ? { sets: 3, repsMin: 8, repsMax: 12, rir: rirBase, rest: 90, effort: 'moderate' }
        : { sets: 3, repsMin: 8, repsMax: 12, rir: 2, rest: 120, effort: 'hard' };
    case 'secondary':
      return novice
        ? { sets: 2, repsMin: 10, repsMax: 12, rir: rirBase, rest: 75, effort: 'moderate' }
        : { sets: 3, repsMin: 10, repsMax: 12, rir: 1, rest: 90, effort: 'hard' };
    case 'accessory':
    case 'warmup':
    case 'conditioning':
    default:
      return novice
        ? { sets: 2, repsMin: 12, repsMax: 15, rir: rirBase, rest: 60, effort: 'moderate' }
        : { sets: 3, repsMin: 12, repsMax: 15, rir: 1, rest: 60, effort: 'moderate' };
  }
}

const LEVEL_RANK = { beginner: 0, intermediate: 1, advanced: 2 } as const;
const EXP_LEVEL: Record<Experience, number> = { beginner: 0, returning: 1, intermediate: 1, experienced: 2 };

/** Pick the best eligible exercise for a template item in one venue. */
/**
 * Home kit rarely loads a movement heavily enough to count as an anchor, and
 * without a pull-up bar a band row stands in for a vertical pull. These
 * equivalences apply only at home; the validator uses the same rules.
 */
const HOME_ROLE_FALLBACK: Partial<Record<Role, Role>> = { anchor: 'primary', primary: 'secondary' };
const HOME_PATTERN_FALLBACK: Partial<Record<MovementPattern, MovementPattern>> = { vertical_pull: 'horizontal_pull' };
/**
 * In a gym, a main-lift slot may also take a primary lift. Ranking still
 * prefers true anchors; this matters when a health limit blocks every anchor
 * of a pattern (for example heavy bracing with high blood pressure), so the
 * week keeps a squat or hinge as its main lift instead of dropping it.
 */
const GYM_ROLE_FALLBACK: Partial<Record<Role, Role>> = { anchor: 'primary' };
export function roleAccepts(venue: 'gym' | 'home', slotRole: Role, e: Pick<Exercise, 'roles'>): boolean {
  if (e.roles.includes(slotRole)) return true;
  const alt = (venue === 'home' ? HOME_ROLE_FALLBACK : GYM_ROLE_FALLBACK)[slotRole];
  return alt !== undefined && e.roles.includes(alt);
}
export function patternAccepts(venue: 'gym' | 'home', slotPattern: MovementPattern, e: Pick<Exercise, 'patterns'>): boolean {
  if (e.patterns.includes(slotPattern)) return true;
  const alt = venue === 'home' ? HOME_PATTERN_FALLBACK[slotPattern] : undefined;
  return alt !== undefined && e.patterns.includes(alt);
}

export function pickExercise(
  t: TemplateItem,
  venue: 'gym' | 'home',
  ctx: PlanningContext,
  catalog: CatalogView,
  experience: Experience,
  used: ReadonlySet<string>,
): Exercise | null {
  const roleOk = (e: Exercise) => roleAccepts(venue, t.role, e);
  for (const id of t.prefer?.[venue] ?? []) {
    const e = catalog.get(id);
    if (e && !used.has(e.id) && roleOk(e) && patternAccepts(venue, t.pattern, e) && isEligible(e, ctx)) return e;
  }
  const maxLevel = EXP_LEVEL[experience];
  const scored = catalog
    .all()
    .filter((e) => !used.has(e.id) && e.patterns.includes(t.pattern) && roleOk(e) && isEligible(e, ctx))
    .map((e) => {
      const overlap = e.primaryTargets.filter((x) => t.targets.includes(x)).length;
      const levelPenalty = LEVEL_RANK[e.level] > maxLevel ? 3 : 0;
      const primaryPattern = e.patterns[0] === t.pattern ? 1 : 0;
      const exactRole = e.roles.includes(t.role) ? 1 : 0;
      return { e, score: overlap * 2 + primaryPattern + exactRole - levelPenalty };
    })
    .sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id));
  return scored[0]?.e ?? null;
}

export interface TemplateInput {
  daysPerWeek: number;
  experience: Experience;
  primaryGoal: Goal;
  goals: Goal[];
  focusAreas: Target[];
  gymCtx: PlanningContext | null;
  homeCtx: PlanningContext | null;
  catalog: CatalogView;
  /** Session length the week must fit, in minutes. */
  sessionMinutes?: number;
  /** The person's own starting-point choice; with a fat-loss goal it sets the cardio dose (D-35). */
  startingPoint?: StartingPointChoice;
  /** Age in years; from 55 the dose is trimmed, from 60 sets and loads are kept moderate (ACSM older adults). */
  ageYears?: number;
  /** Body-mass index, when height and weight are known; 30 or more keeps every set short of grinding. */
  bmi?: number | null;
  /** Internal: leave band and bodyweight reps as the template has them. */
  skipRepsPhase?: boolean;
}

/** Body-mass index from metric height and weight, or null when either is missing. */
export function bodyMassIndex(heightCm: number | null | undefined, weightKg: number | null | undefined): number | null {
  return heightCm && weightKg ? Math.round((weightKg / (heightCm / 100) ** 2) * 10) / 10 : null;
}

/**
 * Age and body size (D-43). Two independent coach panels, working from ACSM's older-adult and
 * obesity guidance, agreed on these and the template alone missed them:
 * - from 60 (or from 50 with a BMI of 30+): about 2 sets an exercise, 10–15 reps (strength main
 *   lifts 5–8), at least 2 reps in reserve;
 * - 55–59: no exercise above 3 sets, accessories at 2;
 * - BMI 30+: at least 2 reps in reserve on every set;
 * - band-loaded exercises in a home-only plan, and bodyweight leg work for a trained person: 12–20 reps when the session has the time;
 * - avoiding heavy straining: no exercise above 3 sets.
 */
/** One sentence for "Why this plan?" when age or body size changed the plan, else null. */
export function personNote(ageYears: number | undefined, bmi: number | null | undefined): string | null {
  const age = ageYears ?? 0;
  const b = bmi ?? 0;
  if (age >= 60 || (age >= 50 && b >= 30)) return 'Set for your age and build: about 2 sets an exercise, moderate weights, always a couple of reps left. Joints and recovery come first; it still builds strength.';
  if (age >= 55) return 'Set for your age: no exercise goes above 3 sets, so recovery keeps up.';
  if (b >= 30) return 'Every set stops at least 2 reps short of failure: easier on the joints while you build up.';
  return null;
}

export function personAdjust(slots: ProgramSlot[], input: TemplateInput, phase: 'dose' | 'reps' | 'both' = 'both') {
  const age = input.ageYears ?? 0;
  const bmi = input.bmi ?? 0;
  const gentle = age >= 60 || (age >= 50 && bmi >= 30);
  const mild = !gentle && age >= 55;
  const strength = input.primaryGoal === 'strength';
  // Avoiding heavy straining: no exercise above 3 sets, so hard efforts don't pile up.
  const straining = [input.gymCtx, input.homeCtx].some((c) => c?.restrictions.some((r) => r.status === 'active' && r.code === 'avoid_heavy_straining'));
  for (const slot of slots) for (const it of slot.items) {
    if (it.role === 'warmup' || it.role === 'conditioning') continue;
    const main = it.role === 'anchor' || it.role === 'primary';
    const reps = it.repsMin !== null && it.repsMax !== null;
    if (phase !== 'reps' && gentle) {
      it.sets = Math.min(it.sets, strength && main ? 3 : 2);
      if (reps) {
        const [lo, hi] = strength && main ? [5, 8] : [10, 15];
        it.repsMin = Math.max(it.repsMin!, lo);
        it.repsMax = Math.max(it.repsMax!, hi);
      }
      if (it.rirTarget !== null) it.rirTarget = Math.max(it.rirTarget, 2);
    } else if (phase !== 'reps' && mild) {
      it.sets = Math.min(it.sets, it.role === 'accessory' ? 2 : 3);
    }
    if (phase !== 'reps' && bmi >= 30 && it.rirTarget !== null) it.rirTarget = Math.max(it.rirTarget, 2);
    const home = !it.gymExerciseId && it.homeExerciseId ? input.catalog.get(it.homeExerciseId) : undefined;
    if (phase === 'dose') continue;
    // Bodyweight squats, lunges and hinges are light for a trained person: more reps for the same effort.
    const lightLegs = home?.load.type === 'bodyweight' && ['squat', 'lunge', 'step_up', 'hinge', 'hip_extension'].includes(it.pattern) && input.experience !== 'beginner';
    if (phase !== 'reps' && straining) it.sets = Math.min(it.sets, 3);
    if (reps && (home?.load.type === 'band_level' || lightLegs)) {
      // Only where the session still fits its time: more reps never cost a muscle its sets.
      const before = [it.repsMin, it.repsMax] as const;
      it.repsMin = Math.max(it.repsMin!, 12);
      it.repsMax = Math.max(it.repsMax!, 20);
      if (input.sessionMinutes && slotSeconds(slot, input.catalog) > input.sessionMinutes * 60) [it.repsMin, it.repsMax] = before;
    }
  }
}

export function progressionRule(e: Exercise | null): ProgressionRuleId {
  if (!e) return 'reps_then_load_v1';
  if (e.execution.mode === 'timed') return 'timed_progression_v1';
  if (e.load.type === 'band_level') return 'band_progression_v1';
  if (e.load.type === 'bodyweight' || e.load.type === 'none') return 'hold_v1';
  return 'reps_then_load_v1';
}

export function composeFromTemplate(input: TemplateInput): ProgramBody {
  // Without a muscle-gain goal, sessions are built from compound lifts: arm and lateral-raise
  // isolation adds little for fat loss, fitness or strength (ACSM; D-41). A chosen focus area
  // still adds its own work through the priority add-ons.
  const ISOLATION = new Set<MovementPattern>(['elbow_flexion', 'elbow_extension', 'shoulder_raise']);
  const lean = !input.goals.includes('muscle_gain');
  const templateId = chooseTemplate(input.daysPerWeek, input.experience, input.primaryGoal, upperKitThin(input.gymCtx ?? input.homeCtx, input.catalog));
  const slotCodes = TEMPLATES[templateId]!;
  const areas = priorityAreas(input.focusAreas);
  // Specialisation (D-41): with focus areas, non-focus secondary and accessory work drops a
  // set (never below 2), so the focus work fits. Every muscle keeps its twice-weekly work at
  // a maintaining dose (Bickel 2011: about a third of the volume maintains muscle). Lateral
  // raises keep their sets: short, low-fatigue sets for a muscle presses barely train.
  const focusTargets = new Set<string>(areas.flatMap((a) => PRIORITY_AREAS[a].targets));
  const specialise = areas.length > 0 && input.goals.includes('muscle_gain') && input.experience !== 'beginner';
  const repeatDrop = new Set<string>();
  // Isolation work twice a week gets most of the frequency benefit (Schoenfeld 2016);
  // a third weekly curl, pushdown or rear-delt fly makes way in six-day weeks. Lateral raises
  // stay: no compound lift trains the side delts fully (overhead pressing about half, incline and
  // flat pressing barely), so two raise sessions leave them near 6 sets a week, under the 10+
  // that grows muscle best (Schoenfeld 2017; Pelland 2024, fractional counting).
  const isoCount = new Map<string, number>();
  for (const c of slotCodes) {
    SLOTS[c]!.items.forEach((t, i) => {
      if (t.role !== 'accessory' || !['elbow_flexion', 'elbow_extension', 'rear_delt'].includes(t.pattern)) return;
      const n = (isoCount.get(t.pattern) ?? 0) + 1;
      isoCount.set(t.pattern, n);
      if (n > 2) repeatDrop.add(`${c}.${i}`);
    });
  }
  const slotDef = (c: string) => {
    const d = SLOTS[c]!;
    // Strength keeps triceps work: it carries the lockout of every press.
    const drop = (t: TemplateItem, i: number) => repeatDrop.has(`${c}.${i}`) || (lean && t.role === 'accessory' && ISOLATION.has(t.pattern) && !(t.pattern === 'elbow_extension' && input.goals.includes('strength')));
    return lean || repeatDrop.size ? { ...d, items: d.items.filter((t, i) => !drop(t, i)) } : d;
  };
  const protectedKeys = new Set<string>();
  /** Items that exist only because of a priority (not base items given an extra set). */
  const extraKeys = new Set<string>();
  // Priority budget: about +50% of the area's balanced weekly direct sets (at
  // least 4, at most 9), handed out round-robin so it spreads over the week's
  // sessions. The cap keeps an area that is already well trained from piling
  // up sets whose extra benefit is small and whose fatigue is not. Every set
  // placed is charged at its real count, so the budget is the added dose.
  // Measured before spare time goes to higher band reps, so priority work gets that time first.
  const balanced = areas.length ? composeFromTemplate({ ...input, focusAreas: [], skipRepsPhase: true }) : null;
  const venue: 'gym' | 'home' = input.gymCtx ? 'gym' : 'home';
  const baseCov = balanced ? weeklyCoverage(balanced, input.catalog, venue, input.daysPerWeek) : null;
  const plan = new Map<string, { add: AreaAddon[]; extraSet: AreaAddon[] }>();
  // Per-session room: the program schema allows 10 exercises, the validator 28
  // sets; keep two sets spare for "one more set" boosts.
  const cardio = cardioDose(input.goals, input.startingPoint);
  const fatLoss = cardio !== null;
  const venueCtx = venue === 'gym' ? input.gymCtx : input.homeCtx;
  const kitHas = (pattern: MovementPattern) => !venueCtx || input.catalog.all().some((e) => e.patterns.includes(pattern) && isEligible(e, venueCtx));
  // Count only what this kit can do: at home many template movements drop out.
  const room = new Map(slotCodes.map((c) => {
    const defs = slotDef(c).items.filter((d) => kitHas(d.pattern) || (HOME_PATTERN_FALLBACK[d.pattern] !== undefined && kitHas(HOME_PATTERN_FALLBACK[d.pattern]!)));
    return [c, { items: defs.length + (fatLoss ? 1 : 0), sets: defs.reduce((n, d) => n + schemeFor(d.role, input.experience, input.primaryGoal).sets, 0) + (fatLoss ? 1 : 0), added: 0 }];
  }));
  const kitCan = (add: AreaAddon) => kitHas(add.pattern);
  // Session time: the balanced session's length plus the added sets at that
  // session's average time per set. Work that would not fit the user's session
  // length goes to another day instead of being trimmed again afterwards.
  const capSecs = input.sessionMinutes ? input.sessionMinutes * 60 : Infinity;
  const baseTime = new Map(slotCodes.map((c, i) => {
    const b = balanced?.slots[i];
    const secs = b ? slotSeconds(b, input.catalog) : 0;
    const sets = b ? b.items.reduce((n, x) => n + x.sets, 0) : 0;
    const perSet = sets ? secs / sets : 150;
    // Specialisation trims a set from non-focus work: that time goes to the focus area.
    const trimmed = specialise && b ? b.items.filter((x) => (x.role === 'secondary' || x.role === 'accessory') && x.pattern !== 'shoulder_raise' && x.sets > 2 && !x.targets.some((m) => focusTargets.has(m))).length : 0;
    return [c, { secs: secs - trimmed * perSet, perSet }];
  }));
  const usedSecs = (c: string) => baseTime.get(c)!.secs + room.get(c)!.added * baseTime.get(c)!.perSet;
  const timeFits = (c: string, n: number) => usedSecs(c) + n * baseTime.get(c)!.perSet <= capSecs;
  const fits = (c: string, add: AreaAddon) => {
    if (plan.get(c)?.add.includes(add)) return false;
    const r = room.get(c)!;
    const repeat = slotDef(c).items.filter((d) => d.pattern === add.pattern).length >= 2;
    const n = repeat ? 1 : schemeFor(add.role, input.experience, input.primaryGoal).sets;
    return (repeat || r.items + 1 <= 10) && r.sets + n <= 26 && timeFits(c, n);
  };
  const place = (c: string, add: AreaAddon) => {
    const entry = plan.get(c) ?? { add: [], extraSet: [] };
    entry.add.push(add);
    plan.set(c, entry);
    const r = room.get(c)!;
    const repeat = slotDef(c).items.filter((d) => d.pattern === add.pattern).length >= 2;
    const n = repeat ? 1 : schemeFor(add.role, input.experience, input.primaryGoal).sets;
    if (!repeat) r.items += 1;
    r.sets += n;
    r.added += n;
    return n;
  };
  const costOf = (c: string, add: AreaAddon) => (slotDef(c).items.filter((d) => d.pattern === add.pattern).length >= 2 ? 1 : schemeFor(add.role, input.experience, input.primaryGoal).sets);
  // No room for another exercise: one more set on this session's exercise for
  // the same movement or muscle (at most two per exercise).
  const hostFor = (c: string, add: AreaAddon) => slotDef(c).items.findIndex((d) => d.pattern === add.pattern) >= 0
    ? slotDef(c).items.findIndex((d) => d.pattern === add.pattern)
    : slotDef(c).items.findIndex((d) => d.role !== 'conditioning' && d.role !== 'warmup' && d.targets[0] === add.targets[0]);
  const canExtraSet = (c: string, add: AreaAddon) => {
    const i = hostFor(c, add);
    if (i < 0 || room.get(c)!.sets + 1 > 26 || !timeFits(c, 1)) return false;
    const same = (plan.get(c)?.extraSet ?? []).filter((x) => hostFor(c, x) === i).length;
    return same < 2 && !(plan.get(c)?.extraSet ?? []).includes(add);
  };
  const extraSet = (c: string, add: AreaAddon) => {
    const entry = plan.get(c) ?? { add: [], extraSet: [] };
    entry.extraSet.push(add);
    plan.set(c, entry);
    const r = room.get(c)!;
    r.sets += 1;
    r.added += 1;
  };
  // Areas take turns, one movement each per round and at most two sessions
  // each, so a third priority is not left with whatever room the first two did not use.
  const queue = areas.map((area) => {
    const a = PRIORITY_AREAS[area];
    const baseDirect = baseCov?.[areaKey(area)]?.direct ?? 0;
    // An area of several muscles (Arms: biceps and triceps) places one movement
    // per round so its muscles take turns; one-muscle areas may use two days.
    const muscles = new Set(a.addons.map((x) => x.targets[0]));
    // The muscle with less work in a balanced week goes first (stable for ties).
    const addons = [...a.addons].sort((x, y) => (baseCov?.[x.targets[0]!]?.direct ?? 0) - (baseCov?.[y.targets[0]!]?.direct ?? 0));
    // At least the direct dose the coach panels gave a priority area (8 sets a week for experienced,
    // 6 for intermediate lifters), so a thin balanced week still ends up clearly above it.
    const floor = (input.experience === 'experienced' ? 8 : input.experience === 'intermediate' ? 6 : 0) - baseDirect;
    return { a, addons, budget: Math.min(9, Math.max(4, Math.ceil(baseDirect * 0.5), floor)), round: 0, perRound: muscles.size > 1 ? 1 : 2, relevant: slotCodes.filter((c) => a.slots.includes(slotDef(c).focus)) };
  });
  // Work for one area often trains another chosen area too (lunges: thighs and
  // glutes); it counts toward both, so overlapping areas do not pile up sets.
  const spend = (add: AreaAddon, cost: number) => {
    for (const q of queue) if (add.targets.some((t) => q.a.targets.includes(t))) q.budget -= cost;
  };
  for (let moved = true; moved; ) {
    moved = false;
    for (const q of queue) {
      if (q.budget <= 0 || q.round >= q.addons.length * 2) continue;
      const add = q.addons[q.round % q.addons.length]!;
      q.round += 1;
      moved = true;
      // Skip movements the user's kit can't do (e.g. leg curls at home).
      if (!kitCan(add)) continue;
      // Its own days first, least-loaded first; when those are full (several
      // priorities on the same days), the work moves to another day.
      let targets = q.relevant.filter((c) => fits(c, add));
      if (targets.length === 0) targets = slotCodes.filter((c) => !q.relevant.includes(c) && fits(c, add)).sort((x, y) => usedSecs(x) - usedSecs(y)).slice(0, 1);
      targets.sort((x, y) => room.get(x)!.added - room.get(y)!.added);
      let placed = 0;
      for (const c of targets) {
        // A whole new exercise only while the budget can take most of it; the
        // remainder goes on as single extra sets below.
        if (q.budget <= 0 || placed >= q.perRound || costOf(c, add) > q.budget) break;
        spend(add, place(c, add));
        placed += 1;
      }
      if (placed === 0) {
        const hosts = q.relevant.filter((c) => canExtraSet(c, add)).sort((x, y) => room.get(x)!.added - room.get(y)!.added);
        for (const c of hosts) {
          if (q.budget <= 0 || placed >= 2) break;
          extraSet(c, add);
          placed += 1;
          spend(add, 1);
        }
      }
    }
  }
  // Top-up: a chosen muscle still below the direct dose the coach panels gave a priority area
  // (8 sets a week for experienced, 6 for intermediate lifters) gets more, while time allows.
  const least = !specialise ? 0 : input.experience === 'experienced' ? 8 : input.experience === 'intermediate' ? 6 : 0;
  const addedFor = (m: string) => [...plan].reduce((t, [c, e]) => t
    + e.add.filter((x) => x.targets[0] === m).reduce((u, x) => u + costOf(c, x), 0)
    + e.extraSet.filter((x) => x.targets[0] === m).length, 0);
  for (const q of queue) {
    for (const add of q.addons) {
      const m = add.targets[0]!;
      // Only the muscle the person chose (Arms chosen for biceps: not triceps too).
      if (!(input.focusAreas ?? []).includes(m as Target) || !kitCan(add)) continue;
      for (let guard = 0; guard < 4 && (baseCov?.[m]?.direct ?? 0) + addedFor(m) < least; guard++) {
        const gap = least - (baseCov?.[m]?.direct ?? 0) - addedFor(m);
        // A day that has no work for this muscle yet spreads it over more days.
        const trains = (c: string) => slotDef(c).items.some((d) => d.targets[0] === m) || (plan.get(c)?.add ?? []).some((x) => x.targets[0] === m);
        const host = q.relevant.filter((c) => trains(c) && canExtraSet(c, add)).sort((x, y) => room.get(x)!.added - room.get(y)!.added)[0];
        // A set or two short: one more set on an exercise already there. Further off: a new exercise.
        if (gap <= 2 && host) { extraSet(host, add); continue; }
        const fresh = q.relevant.filter((c) => !trains(c) && fits(c, add)).sort((x, y) => usedSecs(x) - usedSecs(y));
        if (fresh.length) { place(fresh[0]!, add); continue; }
        if (!host) break;
        extraSet(host, add);
      }
    }
  }
  const slots: ProgramSlot[] = slotCodes.map((code) => {
    const def = slotDef(code);
    const defs = [...def.items];
    const boost = new Map<number, number>();
    const more = (i: number) => boost.set(i, (boost.get(i) ?? 0) + 1);
    const priorityDefs = new Set<number>();
    for (const add of plan.get(code)?.extraSet ?? []) {
      const i = hostFor(code, add);
      more(i);
      priorityDefs.add(i);
    }
    for (const add of plan.get(code)?.add ?? []) {
      // Two of this movement already here: one extra set on the first; otherwise add a variation.
      const same = defs.map((d, i) => ({ d, i })).filter(({ d }) => d.pattern === add.pattern);
      if (same.length >= 2) {
        more(same[0]!.i);
        priorityDefs.add(same[0]!.i);
      } else {
        defs.push({ role: add.role, pattern: add.pattern, targets: add.targets, prefer: { gym: add.gym, home: add.home } });
        priorityDefs.add(defs.length - 1);
      }
    }
    if (cardio) {
      // Steady, low-impact options first; carrying extra weight means low-impact only.
      defs.push(cardio.lowImpactOnly
        ? { ...T('conditioning', 'conditioning', ['cardio'], ['treadmill_incline_walk', 'stationary_bike_steady', 'elliptical_steady'], ['low_impact_cardio_circuit', 'low_impact_cardio_circuit']), lowImpact: true }
        : T('conditioning', 'conditioning', ['cardio'], ['treadmill_incline_walk', 'stationary_bike_steady', 'elliptical_steady', 'rower_intervals'], ['low_impact_cardio_circuit', 'low_impact_cardio_circuit']));
    }
    const usedGym = new Set<string>();
    const usedHome = new Set<string>();
    const items: ProgramItem[] = [];
    const omitted: { pattern: MovementPattern; role: Role }[] = [];
    defs.forEach((d0, i) => {
      let d = d0;
      const pick = (t: TemplateItem) => ({
        gym: input.gymCtx ? pickExercise(t, 'gym', t.lowImpact ? lowImpactContext(input.gymCtx) : input.gymCtx, input.catalog, input.experience, usedGym) : null,
        home: input.homeCtx ? pickExercise(t, 'home', t.lowImpact ? lowImpactContext(input.homeCtx) : input.homeCtx, input.catalog, input.experience, usedHome) : null,
      });
      let { gym, home } = pick(d);
      // Priority work is extra volume: an accessory variation of the same movement
      // (a band leg curl for a hamstring priority) is fine when no exercise is
      // reviewed for the add-on's usual role.
      if (!gym && !home && priorityDefs.has(i) && i >= def.items.length && d.role !== 'accessory') {
        const alt = { ...d, role: 'accessory' as const };
        const p = pick(alt);
        if (p.gym || p.home) ({ gym, home, d } = { ...p, d: alt });
      }
      // Home-only with nothing for a vertical pull, no earlier row to add sets to and no later
      // row in this session: a row trains the same back muscles, so it takes the slot.
      const fb = HOME_PATTERN_FALLBACK[d.pattern];
      const homeCtx = input.homeCtx;
      if (!gym && !home && fb && homeCtx && !input.gymCtx && i < def.items.length
        && !items.some((it) => it.homeExerciseId && patternAccepts('home', d.pattern, input.catalog.get(it.homeExerciseId)!))
        // Only the session's own later movements count: a priority add-on is extra work, not a stand-in.
        && !defs.slice(i + 1, def.items.length).some((d2) => d2.pattern === fb && pickExercise(d2, 'home', homeCtx, input.catalog, input.experience, usedHome))) {
        const row = pickExercise({ ...d, pattern: fb, prefer: undefined }, 'home', homeCtx, input.catalog, input.experience, usedHome);
        if (row) {
          home = row;
          d = { ...d, pattern: fb };
        }
      }
      if (!gym && !home && priorityDefs.has(i) && i >= def.items.length && input.homeCtx && !input.gymCtx) {
        // Home kit with no variation of the movement: a lighter exercise for the same muscles
        // (a prone Y raise for the upper back) adds the priority work as a new exercise.
        const alt = lighterStandIn({ role: 'accessory', targets: [...d.targets] }, undefined, { ...input.homeCtx, exclude: usedHome }, input.catalog);
        if (alt && alt.execution.mode === 'reps') {
          home = alt;
          d = { ...d, role: 'accessory', pattern: alt.patterns[0]! };
        }
      }
      if (!gym && !home && priorityDefs.has(i) && i >= def.items.length) {
        // No new variation available here: one extra set on the same movement,
        // else on an exercise in this session that trains the same muscle.
        const host = items.find((it) => it.pattern === d.pattern && it.durationSeconds === null && it.sets < 5)
          ?? items.find((it) => it.role !== 'warmup' && it.role !== 'conditioning' && it.durationSeconds === null && it.sets < 5 && it.targets.includes(d.targets[0]!));
        if (host) {
          host.sets += 1;
          protectedKeys.add(host.key);
        }
        return;
      }
      if (!gym && !home) {
        // Home-only plan with no option for this movement: keep the dose by
        // adding the sets to an earlier item of the same movement (max 5);
        // failing that, a lighter accessory trains the same muscles.
        const host = d.role === 'conditioning' ? undefined : items.find((it) => it.homeExerciseId && !it.gymExerciseId && it.durationSeconds === null && it.sets < 5 && patternAccepts('home', d.pattern, input.catalog.get(it.homeExerciseId)!));
        if (host) {
          host.sets = Math.min(5, host.sets + schemeFor(d.role, input.experience, input.primaryGoal).sets);
          return;
        }
        // A later movement in this session already covers it at home (a band row
        // stands in for a vertical pull): no extra stand-in, the session keeps its time.
        const fallback = HOME_PATTERN_FALLBACK[d.pattern];
        if (fallback && input.homeCtx && defs.slice(i + 1, def.items.length).some((d2) => d2.pattern === fallback && pickExercise(d2, 'home', input.homeCtx!, input.catalog, input.experience, usedHome))) return;
        const standIn = (targets: readonly Target[]) => lighterStandIn({ role: d.role, targets: [...targets] }, undefined, { ...input.homeCtx!, exclude: usedHome }, input.catalog);
        // No row or pulldown with this kit: a prone upper-back raise keeps the back trained (D-41).
        const alt = input.homeCtx && !input.gymCtx && d.role !== 'conditioning'
          ? standIn(d.targets) ?? (d.pattern === 'vertical_pull' || d.pattern === 'horizontal_pull' ? standIn(['upper_back', 'rear_delts']) : null)
          : null;
        if (alt) {
          usedHome.add(alt.id);
          const timed = alt.execution.mode === 'timed';
          items.push({
            key: `${code}.${i + 1}`, role: 'accessory', pattern: alt.patterns[0]!, targets: alt.primaryTargets.slice(0, 3), gymExerciseId: null, homeExerciseId: alt.id,
            sets: Math.min(5, Math.min(3, schemeFor(d.role, input.experience, input.primaryGoal).sets) + (boost.get(i) ?? 0)), repsMin: timed ? null : 10, repsMax: timed ? null : 15, durationSeconds: timed ? 45 : null,
            effort: 'moderate', rirTarget: timed ? null : 2, restSeconds: 60, progressionRuleId: progressionRule(alt),
          });
        } else if (i < def.items.length) {
          // Nothing here can train this movement or its muscles: say so instead of shortening the day silently.
          omitted.push({ pattern: d.pattern, role: d.role });
        }
        return;
      }
      if (gym) usedGym.add(gym.id);
      if (home) usedHome.add(home.id);
      if (priorityDefs.has(i)) protectedKeys.add(`${code}.${i + 1}`);
      if (priorityDefs.has(i) && i >= def.items.length) extraKeys.add(`${code}.${i + 1}`);
      const ref = gym ?? home;
      const timed = ref?.execution.mode === 'timed';
      const s = schemeFor(d.role, input.experience, input.primaryGoal);
      items.push({
        key: `${code}.${i + 1}`,
        role: d.role,
        pattern: d.pattern,
        targets: d.targets.slice(0, 3),
        gymExerciseId: gym?.id ?? null,
        homeExerciseId: home?.id ?? null,
        sets: d.role === 'conditioning' ? 1 : Math.min(5, s.sets + (boost.get(i) ?? 0)) - (specialise && i < def.items.length && !priorityDefs.has(i) && (d.role === 'secondary' || d.role === 'accessory') && d.pattern !== 'shoulder_raise' && !d.targets.some((m) => focusTargets.has(m)) && s.sets + (boost.get(i) ?? 0) > 2 ? 1 : 0),
        repsMin: timed ? null : s.repsMin,
        repsMax: timed ? null : s.repsMax,
        durationSeconds: timed ? (d.role === 'conditioning' ? (cardio?.minutesPerSession ?? 10) * 60 : 45) : null,
        effort: s.effort,
        rirTarget: timed ? null : s.rir,
        restSeconds: d.role === 'conditioning' ? 60 : s.rest,
        progressionRuleId: progressionRule(ref),
      });
    });
    return { slotCode: code, title: def.title, focus: def.focus, items, ...(omitted.length ? { omitted } : {}) };
  });
  ensureMainLift(slots, input, protectedKeys);
  capWeek(slots, input, venue, focusTargets);
  personAdjust(slots, input, 'dose');
  // A single set of an extra exercise is noise: drop it when the session keeps three lifts.
  for (const slot of slots) {
    const repLifts = () => slot.items.filter((i) => i.role !== 'warmup' && i.role !== 'conditioning' && i.durationSeconds === null).length;
    for (const it of [...slot.items]) if (it.role === 'accessory' && it.sets === 1 && repLifts() > 3 && !protectedKeys.has(it.key) && !extraKeys.has(it.key) && !it.targets.some((t) => focusTargets.has(t))) slot.items.splice(slot.items.indexOf(it), 1);
  }
  if (input.sessionMinutes) fitWeek(slots, input, protectedKeys, extraKeys, baseCov, venue, areas, (cardio?.minMinutesPerSession ?? 10) * 60);
  // Higher band and bodyweight reps go last, into time the session has spare.
  if (!input.skipRepsPhase) personAdjust(slots, input, 'reps');

  return {
    schemaVersion: 2,
    blockWeeks: 5,
    lighterWeek: 5,
    slots: slots.filter((s) => s.items.length >= 2),
    reasonCode: 'template_fallback',
    summary: `${slotCodes.length}-session rotation from a reviewed template, matched to your equipment and restrictions.`,
  };
}

/** Estimated seconds for a slot in its longest venue, including the generic warm-up. */
export function slotSeconds(slot: ProgramSlot, catalog: CatalogView): number {
  let gym = 0;
  let home = 0;
  for (const it of slot.items) {
    const g = it.gymExerciseId ? catalog.get(it.gymExerciseId) : undefined;
    const h = it.homeExerciseId ? catalog.get(it.homeExerciseId) : undefined;
    if (g) gym += itemSeconds(g, it);
    if (h) home += itemSeconds(h, it);
  }
  return Math.max(gym, home) + GENERIC_WARMUP_SECONDS;
}

/**
 * Make every session fit the user's time without losing coverage: first drop
 * non-priority accessories whose movement is trained elsewhere in the week,
 * then trim non-priority sets (never below 2). Priority work is cut last.
 */
/**
 * Weekly ceiling per muscle (D-41): past about 20 direct sets a week (22 for the experienced)
 * extra sets add little and cost recovery (Schoenfeld 2017 dose-response; Pelland 2026).
 * Lighter weeks above it give back a set at a time from the non-main work for that muscle,
 * accessories first, never below 2 sets, and only from exercises aimed at that muscle; helper work counts at half, up to 4 sets more.
 * Focus muscles may go 3 sets higher, glutes 6 (squats, hinges and lunges all drive them).
 */
/**
 * Every session opens with a main lift (validator rule). When a kit or limit leaves a
 * session without one (no loaded pull at home, no floor presses), promote the item that
 * can be a main lift; failing that, lead the day with the best main lift the kit allows,
 * as the reviewing coaches did (a squat or split squat on a day with no main press or pull).
 */
const MAIN_PATTERNS: Record<'upper' | 'lower', MovementPattern[]> = {
  upper: ['horizontal_push', 'horizontal_pull', 'vertical_pull', 'vertical_push', 'lunge', 'squat', 'hinge', 'hip_extension'],
  lower: ['squat', 'lunge', 'hinge', 'hip_extension', 'horizontal_push', 'horizontal_pull', 'vertical_pull', 'vertical_push'],
};
function ensureMainLift(slots: ProgramSlot[], input: TemplateInput, protectedKeys: Set<string>) {
  const ctxs = ([['gym', input.gymCtx], ['home', input.homeCtx]] as const).filter((x): x is readonly ['gym' | 'home', PlanningContext] => !!x[1]);
  const idOf = (it: ProgramItem, v: 'gym' | 'home') => (v === 'gym' ? it.gymExerciseId : it.homeExerciseId);
  const scheme = schemeFor('primary', input.experience, input.primaryGoal);
  // Holds (a plank) are not lifts: a session needs three exercises done for reps.
  const lifts = (slot: ProgramSlot) => slot.items.filter((i) => i.role !== 'warmup' && i.role !== 'conditioning' && i.durationSeconds === null);
  for (const slot of slots) {
    const hasMain = () => slot.items.some((i) => i.role === 'anchor' || i.role === 'primary');
    if (hasMain()) continue;
    const promotable = slot.items
      .filter((it) => it.role === 'secondary' || it.role === 'accessory')
      .filter((it) => ctxs.every(([v]) => { const id = idOf(it, v); const e = id ? input.catalog.get(id) : undefined; return !id || (!!e && e.execution.mode === 'reps' && roleAccepts(v, 'primary', e)); }) && ctxs.some(([v]) => !!idOf(it, v)))
      .sort((a, b) => b.sets - a.sets)[0];
    if (promotable) {
      Object.assign(promotable, { role: 'primary', sets: Math.max(promotable.sets, scheme.sets), repsMin: scheme.repsMin, repsMax: scheme.repsMax, rirTarget: scheme.rir, effort: scheme.effort, restSeconds: scheme.rest });
      slot.items.sort((a, b) => (b === promotable ? 1 : 0) - (a === promotable ? 1 : 0));
      protectedKeys.add(promotable.key);
    }
  }
  // A thin kit (bodyweight, no floor work) can leave a session with one or two lifts:
  // fill it to three with main lifts for movements it does not have yet, as coaches did.
  for (const slot of slots) {
    const kind = /lower|leg/i.test(slot.title) ? 'lower' : 'upper';
    for (const pattern of MAIN_PATTERNS[kind]) {
      const main = slot.items.some((i) => i.role === 'anchor' || i.role === 'primary');
      if (main && lifts(slot).length >= 3) break;
      if (slot.items.some((i) => i.pattern === pattern)) continue;
      const picks = ctxs.map(([v, c]) => {
        const used = new Set(slot.items.map((i) => idOf(i, v)).filter((x): x is string => !!x));
        const e = pickExercise({ role: main ? 'accessory' : 'primary', pattern, targets: [] } as unknown as TemplateItem, v, c, input.catalog, input.experience, used);
        return [v, e && e.execution.mode === 'reps' ? e : null] as const;
      });
      const ref = picks.find(([, e]) => e)?.[1];
      if (!ref) continue;
      const key = `${slot.slotCode}.${Math.max(0, ...slot.items.map((i) => Number(i.key.split('.').pop()) || 0)) + 1}`;
      const sc = main ? schemeFor('accessory', input.experience, input.primaryGoal) : scheme;
      const item: ProgramItem = {
        key, role: main ? 'accessory' : 'primary', pattern, targets: ref.primaryTargets.slice(0, 3),
        gymExerciseId: picks.find(([v]) => v === 'gym')?.[1]?.id ?? null,
        homeExerciseId: picks.find(([v]) => v === 'home')?.[1]?.id ?? null,
        sets: sc.sets, repsMin: sc.repsMin, repsMax: sc.repsMax, durationSeconds: null,
        effort: sc.effort, rirTarget: sc.rir, restSeconds: sc.rest, progressionRuleId: progressionRule(ref),
      };
      // A filler is ordinary work the time fit may still remove; a main lift is kept.
      if (main) slot.items.push(item);
      else { slot.items.unshift(item); protectedKeys.add(key); }
    }
    // The session opens with its main lift (after any warm-up).
    const first = slot.items.findIndex((i) => i.role !== 'warmup');
    const mainAt = slot.items.findIndex((i) => i.role === 'anchor' || i.role === 'primary');
    if (first >= 0 && mainAt > first) slot.items.splice(first, 0, ...slot.items.splice(mainAt, 1));
  }
}

function capWeek(slots: ProgramSlot[], input: TemplateInput, venue: 'gym' | 'home', focus: ReadonlySet<string>) {
  const rank: Record<string, number> = { accessory: 0, secondary: 1, primary: 2 };
  const exerciseOf = (it: ProgramItem) => input.catalog.get((venue === 'gym' ? it.gymExerciseId : it.homeExerciseId) ?? it.gymExerciseId ?? it.homeExerciseId ?? '');
  for (let guard = 0; guard < 60; guard++) {
    const cov = weeklyCoverage({ slots } as ProgramBody, input.catalog, venue, input.daysPerWeek);
    const over = MAJOR_MUSCLES.find((m) => {
      const cap = weeklyCeiling(input.experience, m, focus.has(m));
      return (cov[m]?.direct ?? 0) > cap || (cov[m]?.direct ?? 0) + (cov[m]?.indirect ?? 0) > cap + 4;
    });
    if (!over) return;
    // A session that repeats within the week may go down to one set: each set then runs more than once a week.
    const repeats = sessionRepeats(slots.length, input.daysPerWeek);
    // Accessories may also go to one set: they are the smallest work in a session.
    const pick = slots.flatMap((s, si) => s.items.map((it) => ({ it, floor: repeats[si]! > 1 || it.role === 'accessory' ? 1 : 2 })))
      // Only exercises aimed at that muscle, so a face pull is never cut to trim the upper back.
      .filter(({ it, floor }) => it.role in rank && it.sets > floor && (exerciseOf(it)?.primaryTargets[0] === over || (over === 'glutes' && !!exerciseOf(it)?.primaryTargets.includes('glutes'))))
      .map(({ it }) => it)
      .sort((a, b) => rank[a.role]! - rank[b.role]! || b.sets - a.sets)[0]
      // Otherwise accessory work that trains it as a helper (rear-delt flies for the upper back).
      ?? slots.flatMap((s) => s.items)
        .filter((it) => it.role === 'accessory' && it.sets > 2 && ((e) => !!e && (muscleContribution(e)[over] ?? 0) > 0)(exerciseOf(it)))
        .sort((a, b) => b.sets - a.sets)[0];
    if (!pick) return;
    pick.sets -= 1;
  }
}

function fitWeek(slots: ProgramSlot[], input: TemplateInput, protectedKeys: ReadonlySet<string>, extraKeys: ReadonlySet<string>, baseCov: Record<string, MuscleDose> | null, venue: 'gym' | 'home', areas: readonly PriorityArea[], minCardioSeconds: number) {
  const cap = input.sessionMinutes! * 60;
  const exercise = (id: string | null) => (id ? input.catalog.get(id) : undefined);
  const majorsOf = (it: ProgramItem) => (exercise(it.gymExerciseId) ?? exercise(it.homeExerciseId))?.primaryTargets.filter((t) => MAJOR_MUSCLES.includes(t)) ?? [];
  // Priority extras may be cut later, so they never make a base item look redundant.
  const weeklyCount = (pattern: string) => slots.reduce((n, s) => n + s.items.filter((i) => i.pattern === pattern && !extraKeys.has(i.key)).length, 0);
  const onlySource = (it: ProgramItem) => majorsOf(it).some((t) => slots.every((s) => s.items.every((o) => o === it || extraKeys.has(o.key) || !majorsOf(o).includes(t))));
  const rank: Record<string, number> = { conditioning: 0, accessory: 1, secondary: 2, primary: 3, warmup: 4, anchor: 5 };
  const areasOf = (it: ProgramItem) => { const e = exercise(it.gymExerciseId) ?? exercise(it.homeExerciseId); return e ? areas.filter((a) => e.primaryTargets.some((t) => PRIORITY_AREAS[a].targets.includes(t))) : []; };
  for (const slot of slots) {
    let guard = 40;
    const over = () => slotSeconds(slot, input.catalog) > cap || slot.items.reduce((n, i) => n + i.sets, 0) > 28;
    while (over() && guard-- > 0) {
      // Longer fat-loss cardio gives way first, 5 minutes at a time down to its shortest useful length.
      const longCardio = slot.items.find((it) => it.role === 'conditioning' && (it.durationSeconds ?? 0) > minCardioSeconds);
      if (longCardio) {
        longCardio.durationSeconds = Math.max(minCardioSeconds, longCardio.durationSeconds! - 300);
        guard++;
        continue;
      }
      const cov = weeklyCoverage({ slots } as ProgramBody, input.catalog, venue, input.daysPerWeek);
      // Never cut another major muscle, or a chosen area, below its balanced weekly dose.
      const keys = (it: ProgramItem) => [...majorsOf(it), ...areasOf(it).map(areaKey)];
      const keepsBase = (it: ProgramItem, by: number) => protectedKeys.has(it.key) || !baseCov || keys(it).every((k) => (cov[k]?.direct ?? 0) - by >= (baseCov[k]?.direct ?? 0));
      // How far the item's areas are above a balanced week; extras are cut from the largest surplus first.
      const surplus = (it: ProgramItem) => Math.min(...areasOf(it).map((a) => (cov[areaKey(a)]?.direct ?? 0) - (baseCov?.[areaKey(a)]?.direct ?? 0)), 99);
      // Lateral raises keep two sessions a week: presses barely train the side delts.
      const removable = slot.items
        .map((it, idx) => ({ it, idx }))
        .filter(({ it }) => (it.role === 'accessory' || it.role === 'conditioning') && !protectedKeys.has(it.key) && (it.role === 'conditioning' || weeklyCount(it.pattern) > (it.pattern === 'shoulder_raise' ? 2 : 1)) && !onlySource(it) && keepsBase(it, it.sets))
        .sort((a, b) => rank[a.it.role]! - rank[b.it.role]! || b.idx - a.idx);
      if (removable[0] && slot.items.length > 3) {
        slot.items.splice(removable[0].idx, 1);
        continue;
      }
      const trimmable = slot.items
        .filter((it) => it.role !== 'anchor' && it.role !== 'conditioning' && it.sets > 2 && keepsBase(it, 1))
        .sort((a, b) => Number(protectedKeys.has(a.key)) - Number(protectedKeys.has(b.key)) || (protectedKeys.has(a.key) ? surplus(b) - surplus(a) : 0) || rank[a.role]! - rank[b.role]!);
      if (!trimmable[0]) {
        // Next, drop a whole priority extra: other muscles keep their usual dose
        // before priorities get more (Why says the time left no room).
        const extra = slot.items.map((it, idx) => ({ it, idx })).filter(({ it }) => extraKeys.has(it.key) && !onlySource(it)).sort((a, b) => surplus(b.it) - surplus(a.it) || rank[a.it.role]! - rank[b.it.role]! || b.idx - a.idx);
        if (extra[0] && slot.items.length > 3) {
          slot.items.splice(extra[0].idx, 1);
          continue;
        }
        // Last resort so the session fits: trim any non-anchor work, lowest priority first.
        const any = slot.items.filter((it) => it.role !== 'anchor' && it.sets > 2).sort((a, b) => rank[a.role]! - rank[b.role]!);
        if (!any[0]) break;
        any[0].sets -= 1;
        continue;
      }
      if (!trimmable[0]) break;
      trimmable[0].sets -= 1;
    }
  }
}

export function templateIdFor(daysPerWeek: number, experience: Experience, primaryGoal?: Goal, thinUpper = false): string {
  return `${TEMPLATE_VERSION}/${chooseTemplate(daysPerWeek, experience, primaryGoal, thinUpper)}`;
}
