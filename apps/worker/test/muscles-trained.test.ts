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
