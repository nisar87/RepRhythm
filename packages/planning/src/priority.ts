/**
 * Muscle priorities and weekly coverage. A priority area gets extra direct
 * sets spread over at least two sessions a week, while every other major
 * muscle keeps its usual dose. Basis: weekly sets per muscle drive growth in a
 * dose-dependent way, and training a muscle at least twice a week is the usual
 * recommendation (ACSM 2026 position stand; Schoenfeld et al. 2017 meta-analysis).
 */
import type { Experience, MovementPattern, ProgramBody, ProgramSlot, Role, Target } from '@reprhythm/contracts';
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
      A('secondary', 'hip_extension', ['glutes'], ['machine_hip_thrust', 'smith_machine_hip_thrust', 'barbell_hip_thrust', 'cable_glute_kickback'], ['mini_band_hip_thrust', 'mini_band_glute_bridge', 'single_leg_glute_bridge']),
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
      A('secondary', 'knee_flexion', ['hamstrings'], ['seated_leg_curl', 'lying_leg_curl'], ['mini_band_standing_leg_curl', 'mini_band_prone_leg_curl', 'long_band_prone_leg_curl', 'long_band_standing_leg_curl']),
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

/**
 * Stored focus targets with one area's targets moved to the front, the rest in
 * their order. The first priority gets session room first, so this is how a
 * user chooses which priority wins when time is short.
 */
export function putPriorityFirst(focusAreas: readonly Target[], area: PriorityArea): Target[] {
  const mine = focusAreas.filter((t) => areaForTarget(t) === area);
  return [...mine, ...focusAreas.filter((t) => areaForTarget(t) !== area)];
}

export const AREA_TARGET: Record<PriorityArea, Target> = {
  glutes: 'glutes', legs: 'quads', hamstrings: 'hamstrings', calves: 'calves', chest: 'chest', back: 'lats', shoulders: 'side_delts', arms: 'biceps', core: 'abs',
};

export interface MuscleDose {
  /** Sets where the muscle is a main target of the movement (see {@link muscleContribution}). */
  direct: number;
  /** Sets where it only helps, already counted at half. */
  indirect: number;
  /** Sessions where it is a listed primary target. */
  sessions: number;
}

/**
 * The muscles each movement is built to train. Catalog records list every
 * muscle that works hard as "primary" (a dumbbell press lists chest, triceps
 * and front delts), so the movement decides which of them a set counts for in
 * full; the others helped and count at half.
 */
const PRIME: Partial<Record<MovementPattern, Target[]>> = {
  horizontal_push: ['chest'], vertical_push: ['front_delts'],
  horizontal_pull: ['upper_back', 'lats'], vertical_pull: ['lats', 'upper_back'],
  elbow_flexion: ['biceps'], elbow_extension: ['triceps'], wrist_flexion: ['forearms'], wrist_extension: ['forearms'],
  shoulder_raise: ['side_delts'], rear_delt: ['rear_delts'], scapular: ['upper_back', 'traps'], shoulder_rotation: ['rear_delts'],
  squat: ['quads', 'glutes'], lunge: ['quads', 'glutes'], step_up: ['quads', 'glutes'], hinge: ['hamstrings', 'glutes'],
  hip_extension: ['glutes'], hip_abduction: ['glute_med'], hip_adduction: ['adductors'],
  knee_flexion: ['hamstrings'], knee_extension: ['quads'], calf_raise: ['calves'],
  core_anti_extension: ['abs'], core_flexion: ['abs'], core_rotation: ['obliques', 'abs'], core_anti_rotation: ['obliques', 'abs'], core_lateral: ['obliques'],
};

/**
 * How much one set counts for each muscle: 1 for the muscles the movement is
 * built to train, 0.5 for muscles that help (other listed primaries and all
 * secondaries). This is the "fractional" counting that best predicted growth
 * in the weekly-volume meta-regressions (Pelland et al. 2024), and it stops a
 * press from counting as a full set of chest, shoulders and arms at once.
 */
export function muscleContribution(e: { patterns: readonly MovementPattern[]; primaryTargets: readonly Target[]; secondaryTargets: readonly Target[] }): Partial<Record<Target, number>> {
  const prime = new Set(e.patterns.flatMap((p) => PRIME[p] ?? []));
  const main = e.primaryTargets.filter((t) => prime.has(t));
  const full = main.length ? main : e.primaryTargets;
  const out: Partial<Record<Target, number>> = {};
  for (const t of [...e.primaryTargets, ...e.secondaryTargets]) out[t] = full.includes(t) ? 1 : Math.max(out[t] ?? 0, 0.5);
  return out;
}

/** Weekly dose per muscle and per priority area for one venue. */
/**
 * Sessions run in turn on each chosen day, so with more days than sessions some
 * repeat within a week: with `perWeek` days, session i runs floor(days / n) times,
 * plus once more for the first (days mod n). Without `perWeek` each counts once.
 */
export function sessionRepeats(slots: number, perWeek?: number): number[] {
  if (!perWeek || perWeek === slots) return Array.from({ length: slots }, () => 1);
  // Fewer days than sessions: they take turns across weeks, so each runs that share of a week
  // (one day with sessions A and B: each runs every other week). Totals are rounded below.
  if (perWeek < slots) return Array.from({ length: slots }, () => perWeek / slots);
  return Array.from({ length: slots }, (_, i) => Math.floor(perWeek / slots) + (i < perWeek % slots ? 1 : 0));
}

export function weeklyCoverage(program: ProgramBody, catalog: CatalogView, venue: 'gym' | 'home', perWeek?: number): Record<string, MuscleDose> {
  const out: Record<string, MuscleDose> = {};
  const repeats = sessionRepeats(program.slots.length, perWeek);
  const get = (t: string) => (out[t] ??= { direct: 0, indirect: 0, sessions: 0 });
  const add = (k: string, w: number, sets: number) => {
    if (w >= 1) get(k).direct += sets; else if (w > 0) get(k).indirect += sets * w;
  };
  program.slots.forEach((slot, si) => {
    const times = repeats[si]!;
    const hit = new Set<string>();
    for (const it of slot.items) {
      const id = venue === 'gym' ? it.gymExerciseId ?? it.homeExerciseId : it.homeExerciseId ?? it.gymExerciseId;
      const e = id ? catalog.get(id) : undefined;
      if (!e || it.role === 'conditioning' || it.role === 'warmup') continue;
      const c = muscleContribution(e);
      for (const [t, w] of Object.entries(c)) add(t, w!, it.sets * times);
      // A session trains a muscle when it is a listed primary target (a shoulder
      // press trains the side delts that day, even though its sets count at half).
      for (const t of e.primaryTargets) hit.add(t);
      // An area counts each set once, at the best weight among its muscles.
      for (const [a, def] of Object.entries(PRIORITY_AREAS)) {
        add(areaKey(a as PriorityArea), Math.max(0, ...def.targets.map((t) => c[t] ?? 0)), it.sets * times);
        if (e.primaryTargets.some((t) => def.targets.includes(t))) hit.add(areaKey(a as PriorityArea));
      }
    }
    for (const t of hit) get(t).sessions += times;
  });
  // Shares of a week (fewer days than sessions) are shown as whole sets and days, at least 1 when trained.
  for (const d of Object.values(out)) {
    if (!Number.isInteger(d.direct)) d.direct = d.direct > 0 ? Math.max(1, Math.round(d.direct)) : 0;
    if (!Number.isInteger(d.sessions)) d.sessions = d.sessions > 0 ? Math.max(1, Math.round(d.sessions)) : 0;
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

export const WEEKLY_CEILING: Record<Experience, number> = { beginner: 16, returning: 18, intermediate: 22, experienced: 22 };
/**
 * Most direct weekly sets the rules give one muscle. Glutes get 6 more because
 * squats, hinges and lunges all drive them; a priority 3 more.
 */
export function weeklyCeiling(experience: Experience, muscle: string, priority: boolean): number {
  return WEEKLY_CEILING[experience] + (muscle === 'glutes' ? 6 : 0) + (priority ? 3 : 0);
}
/** The most direct weekly sets asked of a priority area: its first muscle's ceiling, plus 3 when it spans two muscles. */
export function areaCeiling(experience: Experience, area: PriorityArea): number {
  const t = PRIORITY_AREAS[area].targets;
  return weeklyCeiling(experience, t[0]!, true) + (t.length > 1 ? 3 : 0);
}

/**
 * Quality gate for any program (template or Claude): each priority area gets
 * at least +30% direct weekly sets over a balanced week across ≥2 sessions,
 * and no major muscle loses sessions below twice a week (where balanced had it).
 */
export function planQualityIssues(program: ProgramBody, balanced: ProgramBody, catalog: CatalogView, venue: 'gym' | 'home', focus: Target[], perWeek?: number, experience?: Experience): string[] {
  return planQualityReport(program, balanced, catalog, venue, focus, perWeek, experience).map((r) => r.code);
}

/** Same checks with numbers, so a designer can be told exactly what to fix. Only the first three priorities count, as everywhere else. */
export function planQualityReport(program: ProgramBody, balanced: ProgramBody, catalog: CatalogView, venue: 'gym' | 'home', focus: readonly Target[], perWeek?: number, experience?: Experience): { code: string; detail: string }[] {
  const out: { code: string; detail: string }[] = [];
  const pc = weeklyCoverage(program, catalog, venue, perWeek);
  const bc = weeklyCoverage(balanced, catalog, venue, perWeek);
  const direct = (c: Record<string, MuscleDose>, k: string) => c[k]?.direct ?? 0;
  for (const a of priorityAreas(focus)) {
    const k = areaKey(a);
    // +30% over the balanced week, but never past the rules' own weekly ceiling.
    const need = Math.min(Math.ceil(direct(bc, k) * 1.3), experience ? areaCeiling(experience, a) : Infinity);
    if (direct(bc, k) > 0 && direct(pc, k) < need) out.push({ code: `priority_${a}`, detail: `${PRIORITY_AREAS[a].label} (priority) has ${direct(pc, k)} direct weekly sets; needs at least ${need} (balanced week ${direct(bc, k)}).` });
    else if ((pc[k]?.sessions ?? 0) < 2 && (bc[k]?.sessions ?? 0) >= 2) out.push({ code: `priority_${a}`, detail: `${PRIORITY_AREAS[a].label} (priority) is trained in ${pc[k]?.sessions ?? 0} session(s); needs 2+.` });
  }
  for (const m of MAJOR_MUSCLES) {
    const need = Math.min(2, bc[m]?.sessions ?? 0);
    if ((pc[m]?.sessions ?? 0) < need) out.push({ code: `coverage_${m}`, detail: `${m} is a main target in ${pc[m]?.sessions ?? 0} session(s) a week; needs ${need}.` });
    // Dose ceiling (G-DOSE): very high weekly volume adds fatigue for little gain.
    const total = (c: Record<string, MuscleDose>) => (c[m]?.direct ?? 0) + (c[m]?.indirect ?? 0);
    const cap = Math.max(24, total(bc) * 1.6);
    if (total(pc) > cap) out.push({ code: `overdose_${m}`, detail: `${m} gets ${Math.round(total(pc))} weekly sets counting assisting work at half; keep it at or under ${Math.floor(cap)}.` });
  }
  return out;
}
