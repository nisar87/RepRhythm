import { describe, expect, it } from 'vitest';
import { RESTRICTION_RULES, isEligible } from '../src/index.js';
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
});
