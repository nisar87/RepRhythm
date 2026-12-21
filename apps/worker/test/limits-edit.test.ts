import { describe, expect, it } from 'vitest';
import { harness, onboarded, PROFILE } from './helpers/harness.js';

const catalogRow = (h: ReturnType<typeof harness>, id: string) =>
  JSON.parse((h.db.sqlite.prepare('SELECT data FROM catalog_exercises WHERE id = ?').get(id) as { data: string }).data) as { demandTags: string[] };

describe('editing limits from Settings', () => {
  it('one save replaces the setup limits; pain reports stay; changed details restart the limit', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const prof = (await h.call('GET', '/v1/me/profile', { token: acc.token })).json;
    const save = (restrictions: unknown[], rev: number) =>
      h.call('PUT', '/v1/me/profile', { token: acc.token, body: { ...PROFILE, expectedRevision: rev, restrictions } });
    h.db.sqlite.prepare("INSERT INTO restrictions (id, account_id, data, status, updated_at) VALUES ('rst_pain', ?, ?, 'active', '2026-12-01')").run(acc.id,
      JSON.stringify({ id: 'rst_pain', code: 'pain_injury', status: 'active', duration: 'temporary', note: null, clinicianProvided: false, exerciseId: 'leg_press', similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null }));

    let r = await save([{ code: 'no_jumping', duration: 'ongoing', note: null, clinicianProvided: false }], prof.revision);
    expect(r.status).toBe(200);
    const active = () => (h.db.sqlite.prepare("SELECT id, json_extract(data, '$.code') AS code, json_extract(data, '$.duration') AS d FROM restrictions WHERE account_id = ? AND status = 'active' ORDER BY code").all(acc.id) as { id: string; code: string; d: string }[]);
    expect(active().map((x) => x.code)).toEqual(['no_jumping', 'pain_injury']);
    const first = active()[0]!.id;

    // Same details: kept as is.
    r = await save([{ code: 'no_jumping', duration: 'ongoing', note: null, clinicianProvided: false }], r.json.revision);
    expect(active()[0]!.id).toBe(first);
    // Changed to temporary: the old one is resolved and a new one starts.
    r = await save([{ code: 'no_jumping', duration: 'temporary', note: null, clinicianProvided: false }], r.json.revision);
    expect(active()[0]!.id).not.toBe(first);
    expect(active()[0]!.d).toBe('temporary');
    // Removed: only the pain report is left.
    await save([], r.json.revision);
    expect(active().map((x) => x.code)).toEqual(['pain_injury']);
  });

  it('a limit added during a workout rebuilds the exercises not started yet', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    await h.call('POST', `/v1/me/days/${today.localDate}/start`, { token: acc.token, body: {} });
    const items = today.workout.items as { key: string; exerciseId: string }[];
    // Tag an unstarted exercise as jumping, then add the no-jumping limit.
    const target = items[items.length - 1]!;
    const data = catalogRow(h, target.exerciseId);
    data.demandTags = [...data.demandTags, 'jumping'];
    h.db.sqlite.prepare('UPDATE catalog_exercises SET data = ? WHERE id = ?').run(JSON.stringify(data), target.exerciseId);
    h.db.sqlite.exec("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision'");
    const { _resetCatalogCacheForTests } = await import('../src/catalog.js');
    _resetCatalogCacheForTests();

    const res = await h.call('POST', '/v1/me/restrictions', { token: acc.token, body: { code: 'no_jumping', duration: 'temporary', note: null, clinicianProvided: false } });
    expect(res.status).toBe(200);
    const after = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    expect(after.state).toBe('active');
    expect(after.workout.items.map((i: { exerciseId: string }) => i.exerciseId)).not.toContain(target.exerciseId);
  });

  it('a setup change mid-workout (new days and a limit) never makes exercises vanish', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    const start = (await h.call('POST', `/v1/me/days/${today.localDate}/start`, { token: acc.token, body: {} })).json;
    const items = today.workout.items as { key: string; exerciseId: string; role: string }[];
    const first = items.find((i) => i.role !== 'warmup')!;
    await h.call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { token: acc.token, body: { id: 'set_mid_0000000001x', itemKey: first.key, exerciseId: first.exerciseId, setIndex: 1, reps: 8, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() } });
    const target = items[items.length - 1]!;
    const data = catalogRow(h, target.exerciseId);
    data.demandTags = [...data.demandTags, 'jumping'];
    h.db.sqlite.prepare('UPDATE catalog_exercises SET data = ? WHERE id = ?').run(JSON.stringify(data), target.exerciseId);
    h.db.sqlite.exec("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision'");
    const { _resetCatalogCacheForTests } = await import('../src/catalog.js');
    _resetCatalogCacheForTests();
    const prof = (await h.call('GET', '/v1/me/profile', { token: acc.token })).json;
    const body = { ...PROFILE, expectedRevision: prof.revision, profile: { ...PROFILE.profile, weekdays: [0, 2, 4] }, restrictions: [{ code: 'no_jumping', duration: 'temporary', note: null, clinicianProvided: false }] };
    expect((await h.call('PUT', '/v1/me/profile', { token: acc.token, body })).status).toBe(200);
    const after = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    const keys = new Set([...after.workout.items.map((i: { key: string }) => i.key), ...after.workout.droppedItems.map((d: { key: string }) => d.key)]);
    for (const it of items) expect(keys.has(it.key)).toBe(true);
    expect(after.workout.items.map((i: { exerciseId: string }) => i.exerciseId)).not.toContain(target.exerciseId);
    expect(after.workout.items.find((i: { key: string }) => i.key === first.key).exerciseId).toBe(first.exerciseId);
  });
});
