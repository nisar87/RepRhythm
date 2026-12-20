import { describe, expect, it } from 'vitest';
import { RESTRICTION_RULES, buildWorkout, catalogView, composeFromTemplate, isEligible } from '../src/index.js';
import { FULL_GYM_PRESET } from '@reprhythm/contracts';
import { CATALOG } from './fixtures.js';
import { ex } from './fixtures.js';

describe('restriction policy safety', () => {
  it('every limit that filters on demand tags trusts only reviewed tags', () => {
    for (const [code, rule] of Object.entries(RESTRICTION_RULES)) {
      if (rule.blocks.length) expect(rule.requiresReviewedTags, code).toBe(true);
    }
  });
  it('an approved record with unreviewed tags is not offered to someone with a tag-based limit', () => {
    const e = { ...ex('seated_row', { patterns: ['horizontal_pull'], primaryTargets: ['upper_back'], equipment: [] }), demandTagsReviewed: false };
    const restriction = { id: 'r', code: 'no_jumping' as const, status: 'active' as const, duration: 'ongoing' as const, note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
    const ctx = { setting: 'gym' as const, inventory: new Set<string>(), restrictions: [restriction], hidden: [] };
    expect(isEligible(e, ctx as never)).toBe(false);
    expect(isEligible({ ...e, demandTagsReviewed: true }, ctx as never)).toBe(true);
    expect(isEligible(e, { ...ctx, restrictions: [] } as never)).toBe(true);
  });

  it('blood sugar and other limits add one plain note per workout and remove nothing', () => {
    const catalog = catalogView(CATALOG);
    const base = { setting: 'gym' as const, inventory: new Set<string>(FULL_GYM_PRESET), restrictions: [] as never[], hidden: [] };
    const r = (code: 'blood_sugar' | 'other') => ({ id: code, code, status: 'active' as const, duration: 'ongoing' as const, note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null });
    const program = composeFromTemplate({ daysPerWeek: 3, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: base as never, homeCtx: null, catalog, sessionMinutes: 60 });
    const plain = buildWorkout({ program, slotIndex: 0, week: 1, ctx: base as never, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
    const limited = buildWorkout({ program, slotIndex: 0, week: 1, ctx: { ...base, restrictions: [r('blood_sugar'), r('other')] } as never, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
    expect(limited.items.map((i) => i.exerciseId)).toEqual(plain.items.map((i) => i.exerciseId));
    expect(limited.explanation).toContain(RESTRICTION_RULES.blood_sugar.sessionNote);
    expect(limited.explanation).toContain(RESTRICTION_RULES.other.sessionNote);
    expect(limited.explanation.filter((l) => l === RESTRICTION_RULES.blood_sugar.sessionNote)).toHaveLength(1);
  });
});
