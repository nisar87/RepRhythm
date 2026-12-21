import { TARGETS, type SetLog, type Target, type WorkoutItem } from '@reprhythm/contracts';

export interface MuscleSets { target: Target; sets: number }

/** Not muscles: a cardio block or a whole-body tag can't be drawn on the body map or counted as a muscle's set. */
const NOT_A_MUSCLE = new Set<Target>(['cardio', 'full_body']);

/** A logged set that did work: reps or time recorded. A set saved at zero is not a working set. */
export const isWorkingSet = (s: Pick<SetLog, 'reps' | 'durationSeconds'>) => (s.reps ?? 0) > 0 || (s.durationSeconds ?? 0) > 0;

/**
 * Muscles a finished workout trained directly, with logged working sets for each.
 * Each set counts for the main muscles of the exercise it was logged on (a swap
 * counts for the exercise actually done, using the muscles saved at the swap). Warm-ups and the conditioning block
 * are left out, as are planned sets that were never logged.
 */
export function musclesTrained(items: readonly WorkoutItem[], sets: readonly SetLog[], mainTargetsFor: (exerciseId: string) => readonly Target[] | undefined): MuscleSets[] {
  const byKey = new Map(items.map((i) => [i.key, i]));
  const count = new Map<Target, number>();
  for (const s of sets) {
    const item = byKey.get(s.itemKey);
    if (!item || item.role === 'warmup' || item.role === 'conditioning' || !isWorkingSet(s)) continue;
    const main = s.exerciseId === item.exerciseId && item.mainTargets?.length ? item.mainTargets
      : item.earlierMainTargets?.[s.exerciseId] ?? mainTargetsFor(s.exerciseId) ?? [];
    for (const t of new Set(main)) if (!NOT_A_MUSCLE.has(t)) count.set(t, (count.get(t) ?? 0) + 1);
  }
  return [...count].map(([target, n]) => ({ target, sets: n })).sort((a, b) => b.sets - a.sets || TARGETS.indexOf(a.target) - TARGETS.indexOf(b.target));
}
