import { describe, expect, it } from 'vitest';
import { GAP_DECISIONS, findGaps } from '../src/coverage.js';
import { allRecords, loadCatalog } from '../src/catalog-io.js';


describe('coverage gap decisions', () => {
  const gaps = findGaps(allRecords(loadCatalog()));
  it('every remaining gap has a recorded decision with a reason', () => {
    for (const g of gaps) expect(g.decision?.reason, `${g.pattern}/${g.target}/${g.equipmentFamily}`).toBeTruthy();
  });
  it('decisions name real gaps, so stale ones are removed when content arrives', () => {
    const live = new Set(gaps.map((g) => `${g.pattern}/${g.target}/${g.equipmentFamily}`));
    for (const [k, d] of Object.entries(GAP_DECISIONS)) if (d.outcome !== 'not_applicable') expect(live.has(k), k).toBe(true);
  });
});
