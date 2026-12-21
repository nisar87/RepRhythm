/** The finished card counts logged working sets per muscle: swaps count as done, skipped exercises not at all. */
import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('finished workout musclesTrained', () => {
  it('counts a mid-workout swap as the exercise done and leaves a skipped exercise out', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    let today = (await call('GET', '/v1/me/today')).json;
    const date = today.localDate;
    const start = (await call('POST', `/v1/me/days/${date}/start`, {})).json;
    today = (await call('GET', '/v1/me/today')).json;
    const work = today.workout.items.filter((i: { role: string }) => i.role !== 'warmup' && i.role !== 'conditioning');
    expect(work.length).toBeGreaterThanOrEqual(3);
    const [first, skipped, third] = work;
    let n = 0;
    const log = async (it: { key: string; exerciseId: string }, reps: number) =>
      expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { id: `set_mt_${String(n++).padStart(6, '0')}`, itemKey: it.key, exerciseId: it.exerciseId, setIndex: n, reps, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() })).status).toBe(200);
    // One set of the first exercise, then swap it and log two sets of the replacement.
    await log(first, 8);
    const opts = (await call('GET', `/v1/me/days/${date}/swap-options?itemKey=${encodeURIComponent(first.key)}`)).json;
    const rev = (await call('GET', '/v1/me/today')).json.workout.revision;
    expect((await call('POST', `/v1/me/days/${date}/swap`, { itemKey: first.key, exerciseId: opts.options[0].id, expectedRevision: rev })).status).toBe(200);
    const swapped = (await call('GET', '/v1/me/today')).json.workout.items.find((i: { key: string }) => i.key === first.key);
    expect(swapped.exerciseId).not.toBe(first.exerciseId);
    await log(swapped, 10);
    await log(swapped, 10);
    await log(swapped, 0); // saved at zero: not a working set
    // The second exercise is skipped; the third gets two sets.
    await log(third, 12);
    await log(third, 12);
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/finish`, { status: 'partial', effort: 'about_right' })).status).toBe(200);

    const done = (await call('GET', '/v1/me/today')).json;
    expect(done.state).toBe('done');
    const expected = new Map<string, number>();
    const add = (ts: string[], k: number) => { for (const t of new Set(ts)) if (t !== 'cardio' && t !== 'full_body') expected.set(t, (expected.get(t) ?? 0) + k); };
    add(first.mainTargets, 1);
    add(swapped.mainTargets, 2);
    add(third.mainTargets, 2);
    const got = new Map(done.workout.musclesTrained.map((m: { target: string; sets: number }) => [m.target, m.sets]));
    expect(got).toEqual(expected);
    // A muscle only the skipped exercise trains does not appear.
    const onlySkipped = skipped.mainTargets.filter((t: string) => !expected.has(t));
    for (const t of onlySkipped) expect(got.has(t)).toBe(false);
  });
});

describe('finished workout musclesTrained after an exercise is retired', () => {
  async function swapThenRetire(stripSaved: boolean) {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const date = (await call('GET', '/v1/me/today')).json.localDate;
    const start = (await call('POST', `/v1/me/days/${date}/start`, {})).json;
    const first = (await call('GET', '/v1/me/today')).json.workout.items.find((i: { role: string }) => i.role !== 'warmup' && i.role !== 'conditioning');
    const log = async (exerciseId: string, id: string) =>
      expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { id, itemKey: first.key, exerciseId, setIndex: 0, reps: 8, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() })).status).toBe(200);
    await log(first.exerciseId, 'set_rt_000001');
    const opts = (await call('GET', `/v1/me/days/${date}/swap-options?itemKey=${encodeURIComponent(first.key)}`)).json;
    const rev = (await call('GET', '/v1/me/today')).json.workout.revision;
    expect((await call('POST', `/v1/me/days/${date}/swap`, { itemKey: first.key, exerciseId: opts.options[0].id, expectedRevision: rev })).status).toBe(200);
    const swapped = (await call('GET', '/v1/me/today')).json.workout.items.find((i: { key: string }) => i.key === first.key);
    expect(swapped.earlierMainTargets[first.exerciseId]).toEqual(first.mainTargets);
    await log(swapped.exerciseId, 'set_rt_000002');
    if (stripSaved) {
      // A workout swapped before this version saved no earlier muscles.
      const row = h.db.sqlite.prepare('SELECT snapshot FROM workouts WHERE id = ?').get(start.workoutId) as { snapshot: string };
      const snap = JSON.parse(row.snapshot);
      for (const i of snap.items) delete i.earlierMainTargets;
      h.db.sqlite.prepare('UPDATE workouts SET snapshot = ? WHERE id = ?').run(JSON.stringify(snap), start.workoutId);
    }
    // The exercise done first is retired from the catalog.
    h.db.sqlite.prepare("UPDATE catalog_exercises SET status = 'retired' WHERE id = ?").run(first.exerciseId);
    h.db.sqlite.prepare("UPDATE catalog_meta SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT) WHERE key = 'revision'").run();
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/finish`, { status: 'partial', effort: 'about_right' })).status).toBe(200);
    const got = new Map((await call('GET', '/v1/me/today')).json.workout.musclesTrained.map((m: { target: string; sets: number }) => [m.target, m.sets]));
    const want = new Map<string, number>();
    for (const t of new Set<string>(first.mainTargets)) want.set(t, (want.get(t) ?? 0) + 1);
    for (const t of new Set<string>(swapped.mainTargets)) want.set(t, (want.get(t) ?? 0) + 1);
    expect(got).toEqual(want);
  }
  it('keeps credit for a set logged before the swap (muscles saved at the swap)', () => swapThenRetire(false));
  it('keeps credit for an older workout with nothing saved (retired record looked up)', () => swapThenRetire(true));
});
