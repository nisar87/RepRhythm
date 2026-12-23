import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

type Item = { key: string; exerciseId: string; sets: number };
type View = { localDate: string; state: string; workout: { id: string; revision: number; setting: string; items: Item[] } };

describe('switching place mid-workout (gym too busy, finish at home)', () => {
  it('keeps the sets done, moves the rest of the exercise and the untouched ones to home, and back', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t0 = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    const start = await h.call('POST', `/v1/me/days/${t0.localDate}/start`, { token: acc.token, body: {} });
    expect(start.status).toBe(200);
    let v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    expect(v.workout.setting).toBe('gym');
    const first = v.workout.items.find((i) => i.sets >= 2)!;
    const set = { id: 'set_move_place_1', itemKey: first.key, exerciseId: first.exerciseId, setIndex: 0, reps: 8, loadKg: 40, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() };
    expect((await h.call('POST', `/v1/me/workouts/${v.workout.id}/sets`, { token: acc.token, body: set })).status).toBe(200);
    v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;

    const home = await h.call('POST', `/v1/me/days/${t0.localDate}/adapt`, { token: acc.token, body: { setting: 'home', expectedRevision: v.workout.revision } });
    expect(home.status).toBe(200);
    const hv = home.json as View;
    expect(hv.state).toBe('active');
    expect(hv.workout.setting).toBe('home');
    const done = hv.workout.items.find((i) => i.key === first.key)!;
    expect(done.exerciseId).toBe(first.exerciseId);
    expect(done.sets).toBe(1);
    const rest = hv.workout.items.find((i) => i.key === `${first.key}h`);
    expect(rest, "the rest of the exercise moves home").toBeDefined();
    expect(rest!.sets).toBe(first.sets - 1);
    expect(rest!.exerciseId).not.toBe(first.exerciseId);

    const back = await h.call('POST', `/v1/me/days/${t0.localDate}/adapt`, { token: acc.token, body: { setting: 'gym', expectedRevision: hv.workout.revision } });
    expect(back.status).toBe(200);
    const bv = back.json as View;
    expect(bv.workout.setting).toBe('gym');
    expect(new Set(bv.workout.items.map((i) => i.key)).size).toBe(bv.workout.items.length);
    // Back at the gym: the exercise is whole again and nothing the gym plan has is missing.
    const whole = bv.workout.items.find((i) => i.key === first.key)!;
    expect(whole.sets).toBe(first.sets);
    expect(bv.workout.items.some((i) => i.key === `${first.key}h`)).toBe(false);
    expect(bv.workout.items.map((i) => i.key)).toEqual(v.workout.items.map((i) => i.key));
  });

  it('a workout carried past midnight can still be swapped, eased for pain and moved', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t0 = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    expect((await h.call('POST', `/v1/me/days/${t0.localDate}/start`, { token: acc.token, body: {} })).status).toBe(200);
    const y = new Date(Date.parse(`${t0.localDate}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    h.db.sqlite.prepare("UPDATE workouts SET local_date = ?, snapshot = json_set(snapshot, '$.localDate', ?)").run(y, y);
    const v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    expect(v.state).toBe('active');
    const item = v.workout.items.find((i) => i.sets >= 2)!;
    expect((await h.call('GET', `/v1/me/days/${t0.localDate}/swap-options?itemKey=${item.key}`, { token: acc.token })).status).toBe(200);
    expect((await h.call('GET', `/v1/me/days/${t0.localDate}/pain-options?itemKey=${item.key}`, { token: acc.token })).status).toBe(200);
    const moved = await h.call('POST', `/v1/me/days/${t0.localDate}/adapt`, { token: acc.token, body: { setting: 'home', expectedRevision: v.workout.revision } });
    expect(moved.status).toBe(200);
    expect((moved.json as View).workout.setting).toBe('home');
  });
});
