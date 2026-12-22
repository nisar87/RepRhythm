import { describe, expect, it } from 'vitest';
import { snapToPounds } from '../src/builder.js';

const lb = (kg: number) => Math.round(kg * 2.20462 * 10) / 10;

describe('loads for imperial users (final audit 6)', () => {
  it('an increase from 50 lb goes to 55 lb, never 54.5', () => {
    const last = 50 / 2.20462;
    expect(lb(snapToPounds(last + 2, last))).toBe(55);
    expect(lb(snapToPounds(last + 1, last))).toBe(55);
    expect(lb(snapToPounds(last + 5, last))).toBe(60);
  });
  it('a decrease goes down in 5 lb steps, never below 5 lb', () => {
    const last = 50 / 2.20462;
    expect(lb(snapToPounds(last * 0.95, last))).toBe(45);
    expect(lb(snapToPounds(1, 1.5))).toBe(5);
  });
});
