import { describe, expect, it } from 'vitest';
import { allRecords, loadCatalog } from '../src/catalog-io.js';
import { runtimeGapRequests, type RuntimeGap } from '../src/draft-gaps.js';
import { assertCatalogOnly } from '../src/claude-client.js';

const existing = allRecords(loadCatalog());
const gap = (key: string, setting: 'gym' | 'home', kit: string[], pattern: RuntimeGap['scenario']['pattern'], target: RuntimeGap['scenario']['target']): RuntimeGap => ({ key, scenario: { setting, kit, pattern, target, cause: 'equipment' } });

describe('runtime gaps → draft requests', () => {
  it('drafts only where the catalog lacks options, using the best kit the person had', () => {
    const r = runtimeGapRequests(
      [
        gap('a', 'home', ['bodyweight', 'mini_band'], 'vertical_pull', 'lats'),
        gap('b', 'gym', ['bodyweight', 'barbell', 'cable', 'machines'], 'squat', 'quads'),
        gap('c', 'home', ['bodyweight', 'mini_band'], 'vertical_pull', 'lats'),
      ],
      existing,
    );
    expect(r.requests.map((x) => x.key)).toEqual(['a']);
    expect(r.requests[0]!.equipmentFamily).toBe('mini_band');
    expect(r.coveredByExisting.map((x) => x.key)).toEqual(['b']);
    expect(r.coveredByExisting[0]!.ids.length).toBeGreaterThanOrEqual(2);
  });
  it('the request sent out holds catalog vocabulary only', () => {
    const r = runtimeGapRequests([gap('home|bodyweight+mini_band|primary|vertical_pull|lats|31-45|some|equipment', 'home', ['bodyweight', 'mini_band'], 'vertical_pull', 'lats')], existing);
    expect(() => assertCatalogOnly({ gap: r.requests[0] })).not.toThrow();
  });
});
