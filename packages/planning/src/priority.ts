/**
 * Muscle priorities and weekly coverage. A priority area gets extra direct
 * sets spread over at least two sessions a week, while every other major
 * muscle keeps its usual dose. Basis: weekly sets per muscle drive growth in a
 * dose-dependent way, and training a muscle at least twice a week is the usual
 * recommendation (ACSM 2026 position stand; Schoenfeld et al. 2017 meta-analysis).
 */
import type { MovementPattern, ProgramBody, ProgramSlot, Role, Target } from '@reprhythm/contracts';
import type { CatalogView } from './eligibility.js';

export type PriorityArea = 'glutes' | 'legs' | 'hamstrings' | 'calves' | 'chest' | 'back' | 'shoulders' | 'arms' | 'core';

export interface AreaAddon {
  role: Role;
  pattern: MovementPattern;
  targets: Target[];
  gym: string[];
  home: string[];
}

export interface AreaDef {
  label: string;
  /** Muscles that count toward this area. */
  targets: Target[];
  /** Slot focuses where extra work for this area belongs. */
  slots: ProgramSlot['focus'][];
  addons: AreaAddon[];
}

const A = (role: Role, pattern: MovementPattern, targets: Target[], gym: string[], home: string[]): AreaAddon => ({ role, pattern, targets, gym, home });

export const PRIORITY_AREAS: Record<PriorityArea, AreaDef> = {
  glutes: {
    label: 'Glutes', targets: ['glutes', 'glute_med'], slots: ['lower', 'glutes_lower', 'legs', 'full_body'],
    addons: [
      A('secondary', 'hip_extension', ['glutes'], ['machine_hip_thrust', 'smith_machine_hip_thrust', 'cable_glute_kickback'], ['mini_band_hip_thrust', 'mini_band_glute_bridge', 'single_leg_glute_bridge']),
      A('accessory', 'hip_abduction', ['glute_med'], ['machine_hip_abduction', 'cable_standing_hip_abduction'], ['mini_band_lateral_walk', 'mini_band_seated_hip_abduction', 'mini_band_clamshell']),
    ],
  },
  legs: {
    label: 'Front thighs', targets: ['quads'], slots: ['lower', 'glutes_lower', 'legs', 'full_body'],
    addons: [
      A('secondary', 'lunge', ['quads', 'glutes'], ['dumbbell_bulgarian_split_squat', 'dumbbell_reverse_lunge'], ['bodyweight_bulgarian_split_squat', 'bodyweight_split_squat']),
      A('accessory', 'knee_extension', ['quads'], ['leg_extension'], ['wall_sit']),
    ],
  },
  hamstrings: {
    label: 'Back of thighs', targets: ['hamstrings'], slots: ['lower', 'glutes_lower', 'legs', 'full_body'],
    addons: [
      A('secondary', 'knee_flexion', ['hamstrings'], ['seated_leg_curl', 'lying_leg_curl'], []),
      A('secondary', 'hinge', ['hamstrings', 'glutes'], ['dumbbell_romanian_deadlift', 'back_extension'], ['long_band_romanian_deadlift', 'bodyweight_single_leg_rdl']),
    ],
  },
  calves: {
    label: 'Calves', targets: ['calves'], slots: ['lower', 'glutes_lower', 'legs', 'full_body'],
    addons: [A('accessory', 'calf_raise', ['calves'], ['machine_standing_calf_raise', 'machine_seated_calf_raise'], ['bodyweight_calf_raise'])],
  },
  chest: {
    label: 'Chest', targets: ['chest'], slots: ['upper', 'push', 'full_body'],
    addons: [A('secondary', 'horizontal_push', ['chest'], ['incline_dumbbell_press', 'machine_incline_chest_press', 'cable_fly', 'machine_pec_deck_fly'], ['incline_push_up', 'push_up', 'long_band_push_up'])],
  },
  back: {
    label: 'Back', targets: ['lats', 'upper_back'], slots: ['upper', 'pull', 'full_body'],
    addons: [
      A('secondary', 'vertical_pull', ['lats'], ['close_grip_lat_pulldown', 'wide_grip_lat_pulldown', 'straight_arm_pulldown'], ['long_band_anchored_row', 'long_band_bent_over_row']),
      A('secondary', 'horizontal_pull', ['upper_back'], ['incline_dumbbell_row', 'one_arm_dumbbell_row', 'seated_cable_row'], ['long_band_bent_over_row', 'long_band_anchored_row']),
    ],
  },
  shoulders: {
    label: 'Shoulders', targets: ['side_delts', 'rear_delts', 'front_delts'], slots: ['upper', 'push', 'pull', 'full_body'],
    addons: [
      A('accessory', 'shoulder_raise', ['side_delts'], ['cable_lateral_raise', 'machine_lateral_raise', 'dumbbell_lateral_raise'], ['long_band_lateral_raise']),
      A('accessory', 'rear_delt', ['rear_delts'], ['machine_rear_delt_fly', 'face_pull'], ['band_pull_apart']),
    ],
  },
  arms: {
    label: 'Arms', targets: ['biceps', 'triceps'], slots: ['upper', 'push', 'pull', 'full_body'],
    addons: [
      A('accessory', 'elbow_flexion', ['biceps'], ['dumbbell_curl', 'cable_curl', 'ez_bar_preacher_curl'], ['long_band_curl']),
      A('accessory', 'elbow_extension', ['triceps'], ['overhead_cable_triceps_extension', 'rope_triceps_pushdown'], ['long_band_overhead_triceps_extension', 'close_grip_push_up']),
    ],
  },
  core: {
    label: 'Core', targets: ['abs', 'obliques'], slots: ['lower', 'glutes_lower', 'legs', 'full_body', 'upper', 'pull'],
    addons: [A('accessory', 'core_anti_extension', ['abs'], ['ab_wheel_rollout', 'dead_bug'], ['dead_bug', 'front_plank'])],
  },
};

/** Stored focus targets (profile.focusAreas) → user-facing area. */
export function areaForTarget(t: Target): PriorityArea | null {
  for (const [area, def] of Object.entries(PRIORITY_AREAS) as [PriorityArea, AreaDef][]) if (def.targets[0] === t || (area !== 'shoulders' && def.targets.includes(t))) return area;
  if (t === 'side_delts' || t === 'rear_delts' || t === 'front_delts') return 'shoulders';
  return null;
}
/** At most this many areas get extra sets; the rest of the body stays balanced. */
export const MAX_PRIORITIES = 3;

/**
 * The priority areas a profile actually gets: its stored focus targets mapped
 * to areas, de-duplicated, first {@link MAX_PRIORITIES} kept. Every view (plan
 * builder, "Why this plan?", Settings) must use this, so older profiles that
 * stored more targets read the same everywhere.
 */
export function priorityAreas(focusAreas: readonly Target[]): PriorityArea[] {
  return [...new Set(focusAreas.map(areaForTarget).filter((a): a is PriorityArea => a !== null))].slice(0, MAX_PRIORITIES);
}

export const AREA_TARGET: Record<PriorityArea, Target> = {
  glutes: 'glutes', legs: 'quads', hamstrings: 'hamstrings', calves: 'calves', chest: 'chest', back: 'lats', shoulders: 'side_delts', arms: 'biceps', core: 'abs',
};

export interface MuscleDose {
  /** Sets where the muscle is a primary target. */
  direct: number;
  /** Sets where it is a secondary target, counted at half. */
  indirect: number;
  /** Sessions with direct work. */
  sessions: number;
}

/** Weekly dose per muscle for one venue (direct sets + half of indirect sets). */
export function weeklyCoverage(program: ProgramBody, catalog: CatalogView, venue: 'gym' | 'home'): Record<string, MuscleDose> {
  const out: Record<string, MuscleDose> = {};
  const get = (t: string) => (out[t] ??= { direct: 0, indirect: 0, sessions: 0 });
  for (const slot of program.slots) {
    const hit = new Set<string>();
    for (const it of slot.items) {
      const id = venue === 'gym' ? it.gymExerciseId ?? it.homeExerciseId : it.homeExerciseId ?? it.gymExerciseId;
      const e = id ? catalog.get(id) : undefined;
      if (!e || it.role === 'conditioning' || it.role === 'warmup') continue;
      for (const t of e.primaryTargets) { get(t).direct += it.sets; hit.add(t); }
      for (const t of e.secondaryTargets) get(t).indirect += it.sets / 2;
      // Areas count each set once, even when it trains two of the area's muscles.
      for (const [a, def] of Object.entries(PRIORITY_AREAS)) {
        if (e.primaryTargets.some((t) => def.targets.includes(t))) { get(areaKey(a as PriorityArea)).direct += it.sets; hit.add(areaKey(a as PriorityArea)); }
        else if (e.secondaryTargets.some((t) => def.targets.includes(t))) get(areaKey(a as PriorityArea)).indirect += it.sets / 2;
      }
    }
    for (const t of hit) get(t).sessions += 1;
  }
  return out;
}

/** Coverage key for a whole area (see weeklyCoverage). */
export const areaKey = (a: PriorityArea) => `area:${a}`;

export const MAJOR_MUSCLES: Target[] = ['chest', 'lats', 'upper_back', 'side_delts', 'quads', 'hamstrings', 'glutes'];

/** Combined weekly sets for an area (direct + half indirect), summed over its muscles' best entry. */
export function areaDose(cov: Record<string, MuscleDose>, area: PriorityArea): { sets: number; sessions: number } {
  const d = cov[areaKey(area)];
  return { sets: d ? Math.round((d.direct + d.indirect) * 10) / 10 : 0, sessions: d?.sessions ?? 0 };
}

/**
 * Quality gate for any program (template or Claude): each priority area gets
 * at least +30% direct weekly sets over a balanced week across ≥2 sessions,
 * and no major muscle loses sessions below twice a week (where balanced had it).
 */
export function planQualityIssues(program: ProgramBody, balanced: ProgramBody, catalog: CatalogView, venue: 'gym' | 'home', focus: Target[]): string[] {
  const issues: string[] = [];
  const pc = weeklyCoverage(program, catalog, venue);
  const bc = weeklyCoverage(balanced, catalog, venue);
  const areas = [...new Set(focus.map(areaForTarget).filter((a): a is PriorityArea => a !== null))];
  const direct = (c: Record<string, MuscleDose>, a: PriorityArea) => c[areaKey(a)]?.direct ?? 0;
  for (const a of areas) {
    if (direct(bc, a) > 0 && direct(pc, a) < direct(bc, a) * 1.3) issues.push(`priority_${a}`);
  }
  for (const m of MAJOR_MUSCLES) {
    if ((pc[m]?.sessions ?? 0) < Math.min(2, bc[m]?.sessions ?? 0)) issues.push(`coverage_${m}`);
  }
  return issues;
}
