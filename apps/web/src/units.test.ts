import { beforeEach, describe, expect, it } from 'vitest';
import { fmtDur, fmtLoad, fmtSet, fromShown, getUnits, localizeText, setUnits, toShown } from './units.js';

describe('load units', () => {
  beforeEach(() => localStorage.clear());
  it('defaults to metric', () => {
    expect(getUnits()).toBe('metric');
    expect(fmtLoad(102.5)).toBe('102.5 kg');
  });
  it('shows pounds and stores kg for imperial', () => {
    setUnits('imperial');
    expect(fmtLoad(100)).toBe('220.5 lb');
    expect(fromShown(225)).toBeCloseTo(102.06, 2);
    expect(toShown(fromShown(225))).toBe(225);
  });
  it('rewrites kg amounts in server notes', () => {
    setUnits('imperial');
    expect(localizeText('Last time: 3×12 @ 100 kg. Try 102.5 kg.')).toBe('Last time: 3×12 @ 220.5 lb. Try 226 lb.');
    setUnits('metric');
    expect(localizeText('Try 102.5 kg.')).toBe('Try 102.5 kg.');
  });

  it('shows cardio in minutes and short holds in seconds', () => {
    expect(fmtDur(600)).toBe('10 min');
    expect(fmtDur(45)).toBe('45s');
    expect(fmtDur(90)).toBe('90s');
  });
});

describe('set format', () => {
  beforeEach(() => localStorage.clear());
  const set = (x: Partial<{ reps: number | null; loadKg: number | null; bandLevel: string | null; durationSeconds: number | null }>) => ({ reps: null, loadKg: null, bandLevel: null, durationSeconds: null, ...x });
  it('puts the weight first, then the reps', () => {
    expect(fmtSet(set({ reps: 10, loadKg: 12 }))).toBe('12 kg × 10');
    expect(fmtSet(set({ reps: 12, bandLevel: 'medium' }))).toBe('Medium band × 12');
    expect(fmtSet(set({ reps: 10 }))).toBe('10 reps');
    expect(fmtSet(set({ durationSeconds: 45 }))).toBe('45s');
    expect(fmtSet(set({ reps: 10, loadKg: 0 }))).toBe('10 reps');
  });
});
