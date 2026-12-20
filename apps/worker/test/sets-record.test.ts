import { describe, expect, it } from 'vitest';
import { addAccount, harness, onboarded, PROFILE } from './helpers/harness.js';
import { planRecord } from '../src/routes/workouts.js';

async function started() {
  const h = harness();
  const acc = await onboarded(h);
  const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
  expect(today.state).toBe('workout');
  const date: string = today.localDate;
  const start = await h.call('POST', `/v1/me/days/${date}/start`, { token: acc.token, body: {} });
  const item = today.workout.items[0];
  const other = today.workout.items.find((i: { exerciseId: string }) => i.exerciseId !== item.exerciseId);
  return { h, acc, date, workoutId: start.json.workoutId as string, item, other };
}

const set = (item: { key: string; exerciseId: string }, over: Record<string, unknown> = {}) => ({
  id: 'set_aaaaaaaa1', itemKey: item.key, exerciseId: item.exerciseId, setIndex: 0, reps: 8, loadKg: 60, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: '2026-12-20T10:00:00Z', ...over,
});

describe('POST /workouts/:id/sets', () => {
  it('an exact replay is ok and stores one row (loggedAt may differ)', async () => {
    const { h, acc, workoutId, item } = await started();
    const path = `/v1/me/workouts/${workoutId}/sets`;
    expect((await h.call('POST', path, { token: acc.token, body: set(item) })).status).toBe(200);
    expect((await h.call('POST', path, { token: acc.token, body: set(item) })).status).toBe(200);
    expect((await h.call('POST', path, { token: acc.token, body: set(item, { loggedAt: '2026-12-20T10:00:05Z' }) })).status).toBe(200);
    expect((h.db.sqlite.prepare('SELECT COUNT(*) AS n FROM set_logs').get() as { n: number }).n).toBe(1);
  });

  it('the same id with a different payload is a 409 and changes nothing', async () => {
    const { h, acc, workoutId, item } = await started();
    const path = `/v1/me/workouts/${workoutId}/sets`;
    await h.call('POST', path, { token: acc.token, body: set(item) });
    const res = await h.call('POST', path, { token: acc.token, body: set(item, { reps: 9 }) });
    expect(res.status).toBe(409);
    expect((h.db.sqlite.prepare('SELECT reps FROM set_logs').get() as { reps: number }).reps).toBe(8);
  });

  it('a set id belonging to another account is a 409, not a silent ok', async () => {
    const { h, acc, workoutId, item } = await started();
    await h.call('POST', `/v1/me/workouts/${workoutId}/sets`, { token: acc.token, body: set(item) });
    // A second person with their own workout reuses the id.
    const other = await addAccount(h);
    await h.call('PUT', '/v1/me/profile', { token: other.token, body: PROFILE });
    const t2 = (await h.call('GET', '/v1/me/today', { token: other.token })).json;
    const s2 = await h.call('POST', `/v1/me/days/${t2.localDate}/start`, { token: other.token, body: {} });
    const res = await h.call('POST', `/v1/me/workouts/${s2.json.workoutId}/sets`, { token: other.token, body: set(t2.workout.items[0]) });
    expect(res.status).toBe(409);
    // And nobody can log into someone else's workout.
    expect((await h.call('POST', `/v1/me/workouts/${workoutId}/sets`, { token: other.token, body: set(item, { id: 'set_bbbbbbbb2' }) })).status).toBe(404);
  });

  it('the exercise must belong to the item', async () => {
    const { h, acc, workoutId, item, other } = await started();
    const path = `/v1/me/workouts/${workoutId}/sets`;
    expect((await h.call('POST', path, { token: acc.token, body: set(item, { exerciseId: other.exerciseId }) })).status).toBe(400);
    expect((await h.call('POST', path, { token: acc.token, body: set(item, { exerciseId: 'made_up' }) })).status).toBe(400);
    expect((await h.call('POST', path, { token: acc.token, body: set({ key: 'nope', exerciseId: item.exerciseId }) })).status).toBe(400);
  });

  it('a finished workout takes no new sets, but a replay of a recorded one is still ok', async () => {
    const { h, acc, workoutId, item } = await started();
    const path = `/v1/me/workouts/${workoutId}/sets`;
    await h.call('POST', path, { token: acc.token, body: set(item) });
    await h.call('POST', `/v1/me/workouts/${workoutId}/finish`, { token: acc.token, body: { status: 'completed' } });
    expect((await h.call('POST', path, { token: acc.token, body: set(item) })).status).toBe(200);
    const late = await h.call('POST', path, { token: acc.token, body: set(item, { id: 'set_cccccccc3', setIndex: 1 }) });
    expect(late.status).toBe(400);
    expect((h.db.sqlite.prepare('SELECT COUNT(*) AS n FROM set_logs').get() as { n: number }).n).toBe(1);
  });

  it('a skipped workout takes no sets', async () => {
    const { h, acc, date, workoutId, item } = await started();
    h.db.sqlite.prepare("UPDATE workouts SET status = 'skipped' WHERE id = ?").run(workoutId);
    void date;
    expect((await h.call('POST', `/v1/me/workouts/${workoutId}/sets`, { token: acc.token, body: set(item) })).status).toBe(400);
  });
});

describe('POST /days/:date/record transitions', () => {
  const row = (status: 'active' | 'completed' | 'partial' | 'skipped', revision = 3) => ({ status, revision, one_tap: 0 });
  it('plans every transition explicitly', () => {
    expect(planRecord(undefined, 'completed', 0)).toEqual({ kind: 'insert', status: 'completed' });
    expect(planRecord(undefined, 'skipped', 0)).toEqual({ kind: 'insert', status: 'skipped' });
    expect(planRecord(row('active'), 'completed', 2)).toMatchObject({ kind: 'update', status: 'completed', finish: true });
    expect(planRecord(row('active'), 'skipped', 0)).toMatchObject({ kind: 'update', status: 'partial', finish: true });
    expect(planRecord(row('completed'), 'completed', 2)).toEqual({ kind: 'noop' });
    expect(planRecord(row('completed'), 'partial', 2)).toMatchObject({ kind: 'update', status: 'partial', oneTap: 'keep' });
    expect(planRecord(row('completed'), 'skipped', 0)).toMatchObject({ kind: 'update', status: 'skipped', oneTap: 'clear' });
    expect(planRecord(row('completed'), 'skipped', 2)).toMatchObject({ kind: 'reject', status: 409 });
    expect(planRecord(row('skipped'), 'completed', 0)).toMatchObject({ kind: 'update', status: 'completed', oneTap: 'set' });
  });
  it('a stale expectedRevision is refused', () => {
    expect(planRecord(row('completed', 3), 'partial', 0, 2)).toMatchObject({ kind: 'reject', status: 409 });
    expect(planRecord(undefined, 'completed', 0, 1)).toMatchObject({ kind: 'reject', status: 409 });
    expect(planRecord(row('completed', 3), 'partial', 0, 3)).toMatchObject({ kind: 'update' });
    expect(planRecord(undefined, 'completed', 0, 0)).toMatchObject({ kind: 'insert' });
  });

  it('end to end: skip, correct, refuse a stale revision, refuse skipping a logged workout', async () => {
    const { h, acc, date, workoutId, item } = await started();
    await h.call('POST', `/v1/me/workouts/${workoutId}/sets`, { token: acc.token, body: set(item) });
    const rev = () => (h.db.sqlite.prepare('SELECT status, revision FROM workouts WHERE id = ?').get(workoutId) as { status: string; revision: number });
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'completed', expectedRevision: 0 } })).status).toBe(409);
    const r1 = rev();
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'completed', expectedRevision: r1.revision } })).status).toBe(200);
    expect(rev()).toEqual({ status: 'completed', revision: r1.revision + 1 });
    // A retried tap changes nothing.
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'completed' } })).status).toBe(200);
    expect(rev().revision).toBe(r1.revision + 1);
    const skip = await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'skipped' } });
    expect(skip.status).toBe(409);
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'partial', expectedRevision: r1.revision } })).status).toBe(409);
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'partial', expectedRevision: r1.revision + 1 } })).status).toBe(200);
    expect(rev().status).toBe('partial');
  });

  it('one-tap on an unlogged day, then a correction', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    const date = today.localDate;
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'skipped', expectedRevision: 0 } })).status).toBe(200);
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'skipped', expectedRevision: 0 } })).status).toBe(409);
    expect((await h.call('POST', `/v1/me/days/${date}/record`, { token: acc.token, body: { status: 'completed', expectedRevision: 1 } })).status).toBe(200);
    expect(h.db.sqlite.prepare('SELECT status, one_tap, revision FROM workouts').get()).toEqual({ status: 'completed', one_tap: 1, revision: 2 });
  });
});
