import { describe, expect, it } from 'vitest';
import { dose, restText, weekFrom } from './screens/PlanSheet.js';

describe('plan sheet helpers', () => {
  it('the week strip starts on the plan’s first day (0 = Monday)', () => {
    expect(weekFrom('2026-12-26')).toEqual([5, 6, 0, 1, 2, 3, 4]); // a Saturday
    expect(weekFrom('2026-12-21')[0]).toBe(0); // a Monday
  });
  it('dose and rest read the way the workout screen shows them', () => {
    expect(dose({ sets: 3, repsMin: 8, repsMax: 12, durationSeconds: null })).toBe('3 × 8–12');
    expect(dose({ sets: 2, repsMin: 10, repsMax: 10, durationSeconds: null })).toBe('2 × 10');
    expect(dose({ sets: 3, repsMin: null, repsMax: null, durationSeconds: 45 })).toBe('3 × 45s');
    expect(restText(150)).toBe('2:30');
    expect(restText(45)).toBe('45s');
  });
});
