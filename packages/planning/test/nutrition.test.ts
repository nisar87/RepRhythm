import { describe, expect, it } from 'vitest';
import { nutritionTargets, recoveryGuide, restingEnergy, type NutritionInputs } from '../src/nutrition.js';

const nisar: NutritionInputs = { ageYears: 34, heightCm: 180, weightKg: 80, equationSex: 'male', baselineActivity: 'mostly_sitting', primaryGoal: 'muscle_gain', experience: 'experienced', weekdays: [0, 1, 3, 4], sessionMinutes: 60 };
const sara: NutritionInputs = { ageYears: 28, heightCm: 163, weightKg: 62, equationSex: 'female', baselineActivity: 'on_feet_some', primaryGoal: 'fat_loss', experience: 'beginner', weekdays: [0, 2, 4, 5], sessionMinutes: 45 };

describe('nutrition targets (NUT-01)', () => {
  it('uses Mifflin-St Jeor', () => {
    expect(restingEnergy(80, 180, 34, 'male')).toBe(1760);
    expect(restingEnergy(62, 163, 28, 'female')).toBeCloseTo(1337.75);
  });
  it('matches the hand-worked gym example', () => {
    const r = nutritionTargets(nisar);
    expect(r).toMatchObject({ available: true, maintenanceKcal: 2350, kcal: 2450, proteinG: 130, fatG: 70, carbsG: 325, goalAdjustment: 'surplus' });
  });
  it('matches the hand-worked fat-loss example', () => {
    expect(nutritionTargets(sara)).toMatchObject({ available: true, kcal: 1550, proteinG: 125, fatG: 45, carbsG: 160, goalAdjustment: 'deficit' });
  });
  it('macros add back up to the calories within rounding', () => {
    for (const p of [nisar, sara, { ...nisar, primaryGoal: 'maintenance' as const }, { ...sara, weightKg: 120 }]) {
      const r = nutritionTargets(p);
      if (!r.available) throw new Error('unavailable');
      expect(Math.abs(r.proteinG * 4 + r.carbsG * 4 + r.fatG * 9 - r.kcal)).toBeLessThanOrEqual(25);
    }
  });
  it('a deficit never goes below resting energy', () => {
    const r = nutritionTargets({ ...sara, heightCm: 150, weightKg: 45, ageYears: 60, baselineActivity: 'mostly_sitting', weekdays: [0] });
    if (!r.available) throw new Error('unavailable');
    expect(r.kcal).toBeGreaterThanOrEqual(Math.round(restingEnergy(45, 150, 60, 'female') / 50) * 50);
  });
  it('caps protein at a reference weight for BMI over 30', () => {
    const r = nutritionTargets({ ...nisar, weightKg: 130, primaryGoal: 'fat_loss' });
    if (!r.available) throw new Error('unavailable');
    expect(r.proteinG).toBe(175); // 2.0 × (27 × 1.8²) = 174.96
  });
  it('is unavailable and lists every missing input', () => {
    expect(nutritionTargets({ ...nisar, heightCm: null, equationSex: null })).toEqual({ available: false, method: 'nutrition-v1', missing: ['heightCm', 'equationSex'] });
  });
});

describe('recovery guide (NUT-02)', () => {
  it('gives age-based sleep ranges', () => {
    expect(recoveryGuide({ ageYears: 30, equationSex: 'male', sessionMinutes: 60 }).sleep).toMatchObject({ minHours: 7, maxHours: 9 });
    expect(recoveryGuide({ ageYears: 70, equationSex: 'female', sessionMinutes: 30 }).sleep).toMatchObject({ minHours: 7, maxHours: 8 });
  });
  it('gives EFSA-based drinks with training and heat context', () => {
    const g = recoveryGuide({ ageYears: 30, equationSex: null, sessionMinutes: 60 });
    expect(g.fluids.line).toContain('1.6–2 L');
    expect(g.fluids.extra.join(' ')).toMatch(/0\.5 L per hour/);
    expect(g.fluids.extra.join(' ')).toMatch(/hot weather/);
    expect(g.clinicianNote).toBeNull();
    expect(g.limits).toEqual({ energy: null, fluids: null });
  });
  it('puts clinician limits first when relevant', () => {
    const bp = recoveryGuide({ ageYears: 50, equationSex: 'male', sessionMinutes: 60 }, ['high_blood_pressure']);
    expect(bp.clinicianNote).toMatch(/doctor/);
    expect(bp.limits.fluids).toMatch(/fluid and salt/);
    expect(bp.limits.energy).toBeNull();
    const sugar = recoveryGuide({ ageYears: 50, equationSex: 'female', sessionMinutes: 60 }, ['blood_sugar']);
    expect(sugar.limits.energy).toMatch(/carb/);
    expect(sugar.limits.fluids).toBeNull();
  });
});

import { sessionEnergyRange } from '../src/index.js';
describe('session energy estimate (PRG-02)', () => {
  it('is a rounded range from 3.5–5 METs, only with weight and time', () => {
    expect(sessionEnergyRange(80, 60, 'actual')).toMatchObject({ lowKcal: 280, highKcal: 400, minutes: 60, basis: 'actual' });
    expect(sessionEnergyRange(null, 60, 'planned')).toBeNull();
    expect(sessionEnergyRange(80, 2, 'actual')).toBeNull();
    expect(sessionEnergyRange(80, 600, 'actual')!.minutes).toBe(180);
  });
});
