/// <reference types="node" />
/** A swap that changes between a timed hold and a rep exercise takes the dose of the exercise actually done. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type ProgramItem } from '@reprhythm/contracts';
import { doseFor } from '../src/index.js';

const all = [...['gym', 'home-bands']].flatMap((f) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x)));
const get = (id: string) => all.find((e) => e.id === id)!;
const reps: ProgramItem = { key: 'X.1', role: 'accessory', pattern: 'core_anti_extension', targets: ['abs'], gymExerciseId: 'dead_bug', homeExerciseId: 'dead_bug', sets: 2, repsMin: 12, repsMax: 15, durationSeconds: null, effort: 'moderate', rirTarget: 2, restSeconds: 60, progressionRuleId: 'reps_then_load_v1' } as ProgramItem;

describe('dose after a swap', () => {
  it('a plank in a rep slot becomes a 45-second hold with no rep or reserve target', () => {
    expect(get('front_plank').execution.mode).toBe('timed');
    expect(doseFor(reps, get('front_plank'))).toMatchObject({ repsMin: null, repsMax: null, durationSeconds: 45, rirTarget: null, sets: 2 });
  });
  it('a rep exercise in a timed slot gets 10-15 reps', () => {
    const held = { ...reps, repsMin: null, repsMax: null, durationSeconds: 45, rirTarget: null };
    expect(doseFor(held, get('dead_bug'))).toMatchObject({ repsMin: 10, repsMax: 15, durationSeconds: null, rirTarget: 2 });
  });
  it('leaves matching doses and cardio alone', () => {
    expect(doseFor(reps, get('dead_bug'))).toBe(reps);
    const cardio = { ...reps, role: 'conditioning' as const, repsMin: null, repsMax: null, durationSeconds: 600, rirTarget: null };
    expect(doseFor(cardio, get('dead_bug'))).toBe(cardio);
  });
});
