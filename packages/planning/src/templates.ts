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
import { isEligible, type CatalogView, type PlanningContext } from './eligibility.js';

export const TEMPLATE_VERSION = 'templates-v2';

interface TemplateItem {
  role: Role;
  pattern: MovementPattern;
  targets: Target[];
  prefer?: { gym?: string[]; home?: string[] };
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
      T('anchor', 'squat', ['quads', 'glutes'], ['barbell_back_squat', 'machine_hack_squat', 'leg_press', 'goblet_squat'], ['mini_band_squat', 'bodyweight_squat']),
      T('primary', 'horizontal_push', ['chest', 'triceps'], ['flat_dumbbell_press', 'machine_chest_press', 'barbell_bench_press'], ['push_up', 'incline_push_up']),
      T('primary', 'vertical_pull', ['lats', 'biceps'], ['wide_grip_lat_pulldown', 'machine_assisted_pull_up'], ['long_band_anchored_row', 'long_band_bent_over_row']),
      T('secondary', 'hip_extension', ['glutes', 'hamstrings'], ['machine_hip_thrust', 'barbell_hip_thrust'], ['mini_band_glute_bridge']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['dumbbell_lateral_raise', 'cable_lateral_raise']),
      T('accessory', 'core_anti_extension', ['abs'], ['dead_bug', 'front_plank'], ['dead_bug', 'front_plank']),
    ],
  },
  FULL_B: {
    slotCode: 'FULL_B', title: 'Full body B', focus: 'full_body',
    items: [
      T('anchor', 'hinge', ['hamstrings', 'glutes'], ['dumbbell_romanian_deadlift', 'barbell_romanian_deadlift'], ['long_band_romanian_deadlift', 'bodyweight_single_leg_rdl']),
      T('primary', 'vertical_push', ['front_delts', 'triceps'], ['seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['pike_push_up']),
      T('primary', 'horizontal_pull', ['upper_back', 'lats'], ['seated_cable_row', 'machine_chest_supported_row', 'one_arm_dumbbell_row'], ['long_band_bent_over_row', 'long_band_anchored_row']),
      T('secondary', 'lunge', ['quads', 'glutes'], ['dumbbell_reverse_lunge', 'dumbbell_bulgarian_split_squat'], ['bodyweight_reverse_lunge', 'bodyweight_split_squat']),
      T('accessory', 'horizontal_push', ['chest'], ['cable_fly', 'machine_pec_deck_fly'], ['incline_push_up']),
      T('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_curl', 'cable_curl'], ['long_band_curl']),
      T('accessory', 'core_anti_rotation', ['obliques', 'abs'], ['pallof_press'], ['side_plank']),
    ],
  },
  FULL_C: {
    slotCode: 'FULL_C', title: 'Full body C', focus: 'full_body',
    items: [
      T('anchor', 'hip_extension', ['glutes'], ['machine_hip_thrust', 'barbell_hip_thrust'], ['mini_band_hip_thrust', 'mini_band_glute_bridge']),
      T('primary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'machine_incline_chest_press'], ['push_up']),
      T('primary', 'vertical_pull', ['lats'], ['wide_grip_lat_pulldown', 'pull_up'], ['long_band_bent_over_row', 'long_band_anchored_row']),
      T('secondary', 'knee_flexion', ['hamstrings'], ['seated_leg_curl', 'lying_leg_curl']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown'], ['close_grip_push_up']),
      T('accessory', 'elbow_flexion', ['biceps'], ['cable_curl', 'dumbbell_hammer_curl'], ['long_band_curl']),
      T('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise', 'machine_seated_calf_raise'], ['bodyweight_calf_raise']),
    ],
  },
  UPPER_A: {
    slotCode: 'UPPER_A', title: 'Upper A', focus: 'upper',
    items: [
      T('anchor', 'horizontal_push', ['chest', 'triceps'], ['flat_dumbbell_press', 'barbell_bench_press', 'machine_chest_press'], ['push_up', 'incline_push_up']),
      T('primary', 'vertical_pull', ['lats', 'biceps'], ['wide_grip_lat_pulldown', 'pull_up', 'machine_assisted_pull_up'], ['long_band_anchored_row', 'band_pull_apart']),
      T('secondary', 'vertical_push', ['front_delts'], ['seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['pike_push_up']),
      T('secondary', 'horizontal_pull', ['upper_back'], ['seated_cable_row', 'one_arm_dumbbell_row'], ['long_band_bent_over_row', 'long_band_anchored_row']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['dumbbell_lateral_raise', 'cable_lateral_raise']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown', 'overhead_cable_triceps_extension'], ['long_band_overhead_triceps_extension', 'close_grip_push_up']),
      T('accessory', 'elbow_flexion', ['biceps'], ['cable_curl', 'dumbbell_curl'], ['long_band_curl']),
    ],
  },
  UPPER_B: {
    slotCode: 'UPPER_B', title: 'Upper B', focus: 'upper',
    items: [
      T('anchor', 'horizontal_pull', ['upper_back', 'lats'], ['machine_chest_supported_row', 'seated_cable_row', 'one_arm_dumbbell_row'], ['long_band_bent_over_row', 'long_band_anchored_row']),
      T('primary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'machine_incline_chest_press'], ['push_up']),
      T('secondary', 'vertical_pull', ['lats'], ['wide_grip_lat_pulldown', 'pull_up']),
      T('accessory', 'horizontal_push', ['chest'], ['cable_fly', 'machine_pec_deck_fly'], ['incline_push_up']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['cable_lateral_raise', 'dumbbell_lateral_raise'], ['long_band_lateral_raise']),
      T('accessory', 'rear_delt', ['rear_delts'], ['machine_rear_delt_fly', 'face_pull'], ['band_pull_apart']),
      T('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_curl', 'cable_curl', 'dumbbell_hammer_curl'], ['long_band_curl']),
      T('accessory', 'core_anti_extension', ['abs'], ['cable_crunch', 'dead_bug'], ['dead_bug']),
    ],
  },
  LOWER_A: {
    slotCode: 'LOWER_A', title: 'Lower A', focus: 'lower',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['barbell_back_squat', 'machine_hack_squat', 'leg_press'], ['mini_band_squat', 'bodyweight_squat']),
      T('primary', 'hinge', ['hamstrings', 'glutes'], ['dumbbell_romanian_deadlift', 'barbell_romanian_deadlift'], ['bodyweight_single_leg_rdl', 'long_band_romanian_deadlift']),
      T('secondary', 'lunge', ['quads', 'glutes'], ['dumbbell_reverse_lunge', 'dumbbell_bulgarian_split_squat'], ['bodyweight_reverse_lunge', 'bodyweight_split_squat']),
      T('accessory', 'knee_flexion', ['hamstrings'], ['seated_leg_curl', 'lying_leg_curl']),
      T('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise'], ['bodyweight_calf_raise']),
      T('accessory', 'core_anti_extension', ['abs'], ['dead_bug', 'front_plank'], ['dead_bug', 'front_plank']),
    ],
  },
  LOWER_B: {
    slotCode: 'LOWER_B', title: 'Lower B', focus: 'glutes_lower',
    items: [
      T('anchor', 'hip_extension', ['glutes'], ['machine_hip_thrust', 'barbell_hip_thrust'], ['mini_band_hip_thrust', 'mini_band_glute_bridge']),
      T('primary', 'squat', ['quads', 'glutes'], ['leg_press', 'machine_hack_squat', 'goblet_squat'], ['mini_band_sumo_squat', 'mini_band_squat']),
      T('secondary', 'knee_extension', ['quads'], ['leg_extension']),
      T('secondary', 'knee_flexion', ['hamstrings'], ['lying_leg_curl', 'seated_leg_curl']),
      T('accessory', 'hip_abduction', ['glute_med'], ['machine_hip_abduction'], ['mini_band_lateral_walk', 'mini_band_clamshell']),
      T('accessory', 'core_anti_rotation', ['obliques'], ['pallof_press'], ['side_plank']),
    ],
  },
  PUSH: {
    slotCode: 'PUSH', title: 'Push', focus: 'push',
    items: [
      T('anchor', 'horizontal_push', ['chest', 'triceps'], ['barbell_bench_press', 'flat_dumbbell_press', 'machine_chest_press'], ['long_band_push_up', 'push_up']),
      T('primary', 'vertical_push', ['front_delts'], ['seated_dumbbell_shoulder_press', 'machine_shoulder_press'], ['pike_push_up', 'long_band_overhead_press']),
      T('secondary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'cable_fly', 'machine_pec_deck_fly'], ['incline_push_up', 'push_up']),
      T('accessory', 'shoulder_raise', ['side_delts'], ['cable_lateral_raise', 'dumbbell_lateral_raise'], ['long_band_lateral_raise']),
      T('accessory', 'elbow_extension', ['triceps'], ['rope_triceps_pushdown', 'overhead_cable_triceps_extension'], ['close_grip_push_up', 'long_band_overhead_triceps_extension']),
    ],
  },
  PULL: {
    slotCode: 'PULL', title: 'Pull', focus: 'pull',
    items: [
      T('anchor', 'vertical_pull', ['lats'], ['pull_up', 'wide_grip_lat_pulldown', 'machine_assisted_pull_up'], ['long_band_anchored_row', 'long_band_bent_over_row']),
      T('primary', 'horizontal_pull', ['upper_back'], ['machine_chest_supported_row', 'seated_cable_row'], ['long_band_bent_over_row', 'long_band_anchored_row']),
      T('secondary', 'horizontal_pull', ['lats'], ['one_arm_dumbbell_row', 'seated_cable_row'], ['long_band_anchored_row', 'long_band_bent_over_row']),
      T('accessory', 'rear_delt', ['rear_delts'], ['face_pull', 'machine_rear_delt_fly'], ['band_pull_apart']),
      T('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_hammer_curl', 'cable_curl', 'dumbbell_curl'], ['long_band_curl']),
    ],
  },
  LEGS: {
    slotCode: 'LEGS', title: 'Legs', focus: 'legs',
    items: [
      T('anchor', 'squat', ['quads', 'glutes'], ['machine_hack_squat', 'leg_press', 'barbell_back_squat'], ['mini_band_squat', 'bodyweight_split_squat']),
      T('primary', 'hinge', ['hamstrings', 'glutes'], ['barbell_romanian_deadlift', 'dumbbell_romanian_deadlift'], ['long_band_romanian_deadlift', 'bodyweight_single_leg_rdl']),
      T('secondary', 'hip_extension', ['glutes'], ['machine_hip_thrust', 'barbell_hip_thrust'], ['mini_band_glute_bridge', 'mini_band_hip_thrust']),
      T('accessory', 'knee_extension', ['quads'], ['leg_extension']),
      T('accessory', 'knee_flexion', ['hamstrings'], ['seated_leg_curl']),
      T('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise', 'machine_seated_calf_raise']),
    ],
  },
};

export const TEMPLATES: Record<string, string[]> = {
  full_body_2: ['FULL_A', 'FULL_B'],
  full_body_3: ['FULL_A', 'FULL_B', 'FULL_C'],
  upper_lower_4: ['UPPER_A', 'LOWER_A', 'UPPER_B', 'LOWER_B'],
  hybrid_5: ['UPPER_A', 'LOWER_A', 'PUSH', 'PULL', 'LEGS'],
  hybrid_6: ['UPPER_A', 'LOWER_A', 'PUSH', 'PULL', 'LEGS', 'LOWER_B'],
};

export function chooseTemplate(daysPerWeek: number, experience: Experience): string {
  if (daysPerWeek <= 2) return 'full_body_2';
  if (daysPerWeek === 3) return 'full_body_3';
  if (daysPerWeek === 4 || experience === 'beginner') return experience === 'beginner' ? 'full_body_3' : 'upper_lower_4';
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
  switch (role) {
    case 'anchor':
      if (novice) return { sets: 3, repsMin: 8, repsMax: 12, rir: rirBase, rest: 120, effort: 'moderate' };
      if (goal === 'strength') return { sets: 4, repsMin: 5, repsMax: 8, rir: 2, rest: 180, effort: 'hard' };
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
export function roleAccepts(venue: 'gym' | 'home', slotRole: Role, e: Pick<Exercise, 'roles'>): boolean {
  if (e.roles.includes(slotRole)) return true;
  const alt = venue === 'home' ? HOME_ROLE_FALLBACK[slotRole] : undefined;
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
}

function progressionRule(e: Exercise | null): ProgressionRuleId {
  if (!e) return 'reps_then_load_v1';
  if (e.execution.mode === 'timed') return 'timed_progression_v1';
  if (e.load.type === 'band_level') return 'band_progression_v1';
  if (e.load.type === 'bodyweight' || e.load.type === 'none') return 'hold_v1';
  return 'reps_then_load_v1';
}

export function composeFromTemplate(input: TemplateInput): ProgramBody {
  const templateId = chooseTemplate(input.daysPerWeek, input.experience);
  const slotCodes = TEMPLATES[templateId]!;
  const wantsGlutes = input.focusAreas.includes('glutes');
  const slots: ProgramSlot[] = slotCodes.map((code) => {
    const def = SLOTS[code]!;
    let defs = [...def.items];
    if (wantsGlutes && (def.focus === 'lower' || def.focus === 'full_body' || def.focus === 'legs')) {
      // Glute focus: add an abduction accessory if the slot lacks one.
      if (!defs.some((d) => d.pattern === 'hip_abduction')) {
        defs.push(T('accessory', 'hip_abduction', ['glute_med'], ['machine_hip_abduction', 'cable_standing_hip_abduction'], ['mini_band_lateral_walk', 'mini_band_clamshell']));
      }
    }
    if (input.goals.includes('fat_loss')) {
      defs.push(T('conditioning', 'conditioning', ['cardio'], ['treadmill_incline_walk', 'stationary_bike_steady', 'rower_intervals'], ['low_impact_cardio_circuit', 'low_impact_cardio_circuit']));
    }
    const usedGym = new Set<string>();
    const usedHome = new Set<string>();
    const items: ProgramItem[] = [];
    defs.forEach((d, i) => {
      const gym = input.gymCtx ? pickExercise(d, 'gym', input.gymCtx, input.catalog, input.experience, usedGym) : null;
      const home = input.homeCtx ? pickExercise(d, 'home', input.homeCtx, input.catalog, input.experience, usedHome) : null;
      if (!gym && !home) {
        // Home-only plan with no option for this movement: keep the dose by
        // adding the sets to an earlier item of the same movement (max 5).
        const host = d.role === 'conditioning' ? undefined : items.find((it) => it.homeExerciseId && !it.gymExerciseId && it.durationSeconds === null && patternAccepts('home', d.pattern, input.catalog.get(it.homeExerciseId)!));
        if (host) host.sets = Math.min(5, host.sets + schemeFor(d.role, input.experience, input.primaryGoal).sets);
        return;
      }
      if (gym) usedGym.add(gym.id);
      if (home) usedHome.add(home.id);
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
        sets: d.role === 'conditioning' ? 1 : s.sets,
        repsMin: timed ? null : s.repsMin,
        repsMax: timed ? null : s.repsMax,
        durationSeconds: timed ? (d.role === 'conditioning' ? 600 : 45) : null,
        effort: s.effort,
        rirTarget: timed ? null : s.rir,
        restSeconds: d.role === 'conditioning' ? 60 : s.rest,
        progressionRuleId: progressionRule(ref),
      });
    });
    return { slotCode: code, title: def.title, focus: def.focus, items };
  });

  return {
    schemaVersion: 2,
    blockWeeks: 5,
    lighterWeek: 5,
    slots: slots.filter((s) => s.items.length >= 2),
    reasonCode: 'template_fallback',
    summary: `${slotCodes.length}-session rotation from a reviewed template, matched to your equipment and restrictions.`,
  };
}

export function templateIdFor(daysPerWeek: number, experience: Experience): string {
  return `${TEMPLATE_VERSION}/${chooseTemplate(daysPerWeek, experience)}`;
}
