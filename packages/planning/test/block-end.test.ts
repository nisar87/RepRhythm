import { describe, expect, it } from 'vitest';
import { addDays, blockPosition, prescriptionFor, resolveDay } from '../src/index.js';
import type { ProgramItem } from '@reprhythm/contracts';

// Spec §6 rule 7: a block ends; the next one starts. Nobody stays on the lighter week.
describe('block end', () => {
  const start = '2026-01-05'; // Monday
  it('weeks run 1..5 then start again at week 1 of block 2', () => {
    const weeks = Array.from({ length: 12 }, (_, w) => blockPosition(start, addDays(start, w * 7 + 3), 5));
    expect(weeks.map((p) => p.week)).toEqual([1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2]);
    expect(weeks.map((p) => p.block)).toEqual([1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3]);
  });
  it('a day before the start counts as week 1 of block 1', () => {
    expect(blockPosition(start, addDays(start, -3), 5)).toEqual({ block: 1, week: 1 });
  });
  it('resolveDay reports the block, and week 6 is a normal week again', () => {
    const prog = { startDate: start, slotCount: 4, blockWeeks: 5 };
    const d = resolveDay(prog, [0, 2, 4], [], addDays(start, 35));
    expect(d.week).toBe(1);
    expect(d.block).toBe(2);
  });
  it('only the lighter week inside a block trims sets; week 6 does not', () => {
    const item = { key: 'A.1', role: 'primary', pattern: 'squat', targets: ['quads'], gymExerciseId: 'x', homeExerciseId: null, sets: 4, repsMin: 6, repsMax: 10, durationSeconds: null, effort: 'hard', rirTarget: 2, restSeconds: 150, progressionRuleId: 'reps_then_load_v1' } as ProgramItem;
    const lighter = prescriptionFor(item, blockPosition(start, addDays(start, 28), 5).week, 5, 'normal');
    const next = prescriptionFor(item, blockPosition(start, addDays(start, 35), 5).week, 5, 'normal');
    expect(lighter.sets).toBeLessThan(4);
    expect(next.sets).toBe(4);
  });
});
