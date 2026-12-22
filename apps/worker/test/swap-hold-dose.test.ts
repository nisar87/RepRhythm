import { describe, expect, it } from 'vitest';
import type { WorkoutItem } from '@reprhythm/contracts';
import { swappedItem } from '../src/routes/workouts.js';
import { starterExercises } from './helpers/harness.js';

const ex = (id: string) => starterExercises().find((e) => e.id === id)!;
const deadBug = ex('dead_bug');
const base = {
  key: 'UPPER_B.8', role: 'accessory', exerciseId: deadBug.id, exerciseVersion: deadBug.version, name: deadBug.name, sets: 2, repsMin: 12, repsMax: 15,
  durationSeconds: null, restSeconds: 60, effort: 'moderate', rirTarget: 2, loadType: 'bodyweight', suggestedLoadKg: null, suggestedBandLevel: null, notes: [],
  setup: [], cues: [], pose: null, alt: null, youtubeUrl: null, substitutedFrom: null, rotatedFrom: null, earlierExerciseIds: [], earlierMainTargets: {}, earlierNames: {},
  estimatedSeconds: 120, targets: ['abs'], mainTargets: ['abs'],
} as unknown as WorkoutItem;
const NOTE = 'Swapped in today. Choose a weight that leaves about 2 reps in reserve.';

describe('swapping during a workout between reps and a hold', () => {
  it('a plank swapped in for a rep exercise gets a 45-second hold and no weight advice', () => {
    const out = swappedItem(base, ex('front_plank'), NOTE);
    expect(out).toMatchObject({ exerciseId: 'front_plank', sets: 2, repsMin: null, repsMax: null, durationSeconds: 45, rirTarget: null });
    expect(out.notes.join(' ')).not.toMatch(/weight|reps in reserve/);
  });
  it('a rep exercise swapped in for a hold gets 10-15 reps', () => {
    const held = { ...base, exerciseId: 'front_plank', repsMin: null, repsMax: null, durationSeconds: 45, rirTarget: null } as WorkoutItem;
    expect(swappedItem(held, deadBug, NOTE)).toMatchObject({ repsMin: 10, repsMax: 15, durationSeconds: null, rirTarget: 2 });
  });
  it('a like-for-like swap keeps the planned dose', () => {
    expect(swappedItem(base, ex('bird_dog'), NOTE)).toMatchObject({ repsMin: 12, repsMax: 15, durationSeconds: null, rirTarget: 2, notes: [NOTE] });
  });
});
