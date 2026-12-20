import { describe, expect, it } from 'vitest';
import { checkRelease, latestRelease, overlay, readRelease, releaseSql, type Release } from '../src/release.js';

const path = latestRelease()!;
const rel = readRelease(path);

describe('catalog release', () => {
  it('the latest release in the repo is valid', () => {
    expect(path).toMatch(/catalog-r\d+\.json$/);
    expect(checkRelease(rel)).toEqual([]);
    expect(rel.count).toBeGreaterThan(0);
  });
  it('rejects a draft record and a tampered digest', () => {
    const draft: Release = { ...rel, records: [{ ...rel.records[0]!, review: { ...rel.records[0]!.review, status: 'draft' } }, ...rel.records.slice(1)] };
    expect(checkRelease(draft).join('\n')).toMatch(/status draft/);
    expect(checkRelease(draft).join('\n')).toMatch(/digest/);
  });
  it('overlay prefers the release record unless the repo has a newer version', () => {
    const e = rel.records[0]!;
    const older = { ...e, version: e.version - 1, review: { status: 'draft' as const } };
    const newer = { ...e, version: e.version + 1, review: { status: 'draft' as const } };
    expect(overlay([older], rel).find((x) => x.id === e.id)!.review.status).toBe('approved');
    expect(overlay([newer], rel).find((x) => x.id === e.id)!.version).toBe(e.version + 1);
  });
  it('seed SQL never overwrites a newer version; --replace retires what the release lacks', () => {
    const sql = releaseSql(rel, false, '2026-12-20T00:00:00Z');
    expect(sql).toMatch(/WHERE catalog_exercises\.version <= excluded\.version;/);
    expect(sql).not.toMatch(/retired/);
    expect(sql).toMatch(/'release', 'catalog-r\d+'/);
    const back = releaseSql(rel, true, '2026-12-20T00:00:00Z');
    expect(back).toMatch(/SET status = 'retired'.*NOT IN/);
  });
});
