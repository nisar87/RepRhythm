import { describe, expect, it } from 'vitest';
import type { SetLog, Target, WorkoutItem } from '@reprhythm/contracts';
import { musclesTrained } from '../src/trained.js';

const item = (key: string, exerciseId: string, role: WorkoutItem['role'], mainTargets: Target[]) => ({ key, exerciseId, role, mainTargets, targets: mainTargets }) as unknown as WorkoutItem;
let n = 0;
const set = (itemKey: string, exerciseId: string, reps: number | null, durationSeconds: number | null = null) =>
  ({ id: `s${n++}`, itemKey, exerciseId, setIndex: n, reps, durationSeconds, loadKg: null, bandLevel: null, rir: null, loggedAt: '' }) as SetLog;

describe('musclesTrained', () => {
  const items = [
    item('w', 'cat_cow', 'warmup', ['lower_back']),
    item('a', 'bench_press', 'anchor', ['chest', 'triceps']),
    item('b', 'lat_pulldown', 'primary', ['lats']),
    item('c', 'lateral_raise', 'accessory', ['side_delts']),
    item('z', 'bike', 'conditioning', ['cardio']),
  ];
  const catalog: Record<string, Target[]> = { seated_row: ['upper_back', 'lats'] };

  it('counts logged working sets per main muscle, from the exercise actually done', () => {
    const sets = [
      set('w', 'cat_cow', 10), // warm-up: left out
      set('a', 'bench_press', 8), set('a', 'bench_press', 8), set('a', 'bench_press', 0), // a zero-rep set is not a working set
      set('b', 'lat_pulldown', 10), set('b', 'seated_row', 10), set('b', 'seated_row', 10), // swapped after the first set
      set('z', 'bike', null, 900), // cardio block: left out
      // c (lateral raise) was skipped: nothing logged, nothing counted
    ];
    expect(musclesTrained(items, sets, (id) => catalog[id])).toEqual([
      { target: 'lats', sets: 3 },
      { target: 'chest', sets: 2 },
      { target: 'upper_back', sets: 2 },
      { target: 'triceps', sets: 2 },
    ]);
  });

  it('uses the muscles saved at the swap before the catalog, so a later retirement changes nothing', () => {
    const swapped = { ...item('b', 'seated_row', 'primary', ['upper_back']), earlierMainTargets: { lat_pulldown: ['lats'] } } as unknown as WorkoutItem;
    const sets = [set('b', 'lat_pulldown', 10), set('b', 'seated_row', 10)];
    expect(musclesTrained([swapped], sets, () => undefined)).toEqual([{ target: 'upper_back', sets: 1 }, { target: 'lats', sets: 1 }]);
  });

  it('is empty when nothing was logged', () => {
    expect(musclesTrained(items, [], () => undefined)).toEqual([]);
  });
});
