import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('sets after two swaps', () => {
  it('a set logged on the exercise from the first swap still fits after a second swap', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json;
    const date = today.localDate;
    const start = (await h.call('POST', `/v1/me/days/${date}/start`, { token: acc.token, body: {} })).json;
    let item: { key: string; exerciseId: string } | undefined;
    let first: string | undefined;
    for (const it of today.workout.items as { key: string; exerciseId: string }[]) {
      const opts = (await h.call('GET', `/v1/me/days/${date}/swap-options?itemKey=${it.key}`, { token: acc.token })).json.options ?? [];
      if (opts.length >= 1) { item = it; first = opts[0].id; break; }
    }
    expect(item && first).toBeTruthy();
    let w = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.workout;
    await h.call('POST', `/v1/me/days/${date}/swap`, { token: acc.token, body: { itemKey: item!.key, exerciseId: first, expectedRevision: w.revision } });
    const second = (await h.call('GET', `/v1/me/days/${date}/swap-options?itemKey=${item!.key}`, { token: acc.token })).json.options?.[0]?.id;
    expect(second).toBeTruthy();
    w = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.workout;
    await h.call('POST', `/v1/me/days/${date}/swap`, { token: acc.token, body: { itemKey: item!.key, exerciseId: second, expectedRevision: w.revision } });
    const set = { id: 'set_twoswaps01', itemKey: item!.key, exerciseId: first, setIndex: 0, reps: 8, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() };
    expect((await h.call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { token: acc.token, body: set })).status).toBe(200);
    const other = { ...set, id: 'set_twoswaps02', exerciseId: 'not_in_this_item' };
    expect((await h.call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { token: acc.token, body: other })).status).toBe(400);
  });
});
