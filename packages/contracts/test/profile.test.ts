import { describe, expect, it } from 'vitest';
import { ProfileData } from '../src/profile.js';

describe('starting point', () => {
  const sp = ProfileData.shape.startingPoint;
  it('accepts every body-shape choice, including mixed ones', () => {
    for (const v of ['muscular', 'muscle_some_fat', 'average', 'fairly_lean', 'extra_weight', 'unsure', null]) expect(sp.parse(v)).toBe(v);
  });
  it('is optional and rejects unknown values', () => {
    expect(sp.parse(undefined)).toBeNull();
    expect(() => sp.parse('chubby')).toThrow();
  });
});
