import { describe, expect, it } from 'vitest';
import { addAccount, harness, PROFILE, seedCatalog } from './helpers/harness.js';
import { loadUserState } from '../src/state.js';
import { getCatalog } from '../src/catalog.js';
import { ensureTemplateProgram, storeProgram } from '../src/service.js';

const active = (h: ReturnType<typeof harness>, accountId: string) =>
  h.db.sqlite.prepare("SELECT id FROM programs WHERE account_id = ? AND status = 'active'").all(accountId) as { id: string }[];

async function profileOnly() {
  const h = harness();
  seedCatalog(h);
  const acc = await addAccount(h);
  expect((await h.call('PUT', '/v1/me/profile', { token: acc.token, body: PROFILE })).status).toBe(200);
  return { h, acc };
}

describe('program activation is atomic', () => {
  it('two devices building the first plan at once: one stores it, the other gets that same plan', async () => {
    const { h, acc } = await profileOnly();
    h.db.sqlite.exec('DELETE FROM programs');
    // Both requests read the state before either writes (the race).
    const [s1, s2] = [await loadUserState(h.env, acc.id), await loadUserState(h.env, acc.id)];
    const catalog = await getCatalog(h.env);
    const a = await ensureTemplateProgram(h.env, s1, catalog);
    const b = await ensureTemplateProgram(h.env, s2, catalog);
    expect(a.created).toBe(true);
    expect(b.created).toBe(false);
    expect(b.program!.id).toBe(a.program!.id);
    expect(s2.program!.id).toBe(a.program!.id);
    expect(active(h, acc.id)).toEqual([{ id: a.program!.id }]);
  });

  it('a request holding a stale plan does not supersede the newer one', async () => {
    const { h, acc } = await profileOnly();
    const stale = await loadUserState(h.env, acc.id);
    const fresh = await loadUserState(h.env, acc.id);
    const meta = { source: 'template' as const, templateId: 't', model: null, signature: 'sig', release: 'r', startDate: '2026-12-20' };
    const first = await storeProgram(h.env, fresh, fresh.program!.body, meta);
    expect(first.stored).toBe(true);
    const second = await storeProgram(h.env, stale, stale.program!.body, meta);
    expect(second).toMatchObject({ stored: false, program: { id: first.program.id } });
    expect(active(h, acc.id)).toEqual([{ id: first.program.id }]);
  });

  it('parallel GET /today calls never fail on the one-active-plan index', async () => {
    const { h, acc } = await profileOnly();
    h.db.sqlite.exec('DELETE FROM programs');
    const results = await Promise.all(Array.from({ length: 4 }, () => h.call('GET', '/v1/me/today', { token: acc.token })));
    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    const ids = new Set(results.map((r) => r.json.program?.id));
    expect(ids.size).toBe(1);
    expect(active(h, acc.id)).toHaveLength(1);
  });
});
