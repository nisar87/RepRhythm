/** Browser QA round 2: implausible weights, the extra-day note, and a home row standing in for a pulldown. */
import { describe, expect, it } from 'vitest';
import { addAccount, harness, onboarded, seedCatalog, PROFILE } from './helpers/harness.js';

describe('QA round 2 fixes', () => {
  it('rejects a weight over 500 kg and accepts a heavy but real one', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const today = (await call('GET', '/v1/me/today')).json;
    const start = (await call('POST', `/v1/me/days/${today.localDate}/start`, {})).json;
    const it0 = (await call('GET', '/v1/me/today')).json.workout.items[0];
    const set = (id: string, loadKg: number) => ({ id, itemKey: it0.key, exerciseId: it0.exerciseId, setIndex: 0, reps: 5, loadKg, bandLevel: null, durationSeconds: null, rir: null, loggedAt: new Date().toISOString() });
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, set('set_qa2_000001', 998.81))).status).toBe(400);
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, set('set_qa2_000002', 300))).status).toBe(200);
  });

  it('marks a train-anyway day as an extra day, cleared by reset', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const today = (await call('GET', '/v1/me/today')).json;
    expect(today.extraDay).toBe(false);
    const r = (await call('POST', `/v1/me/days/${today.localDate}/adapt`, { trainAnyway: true, expectedRevision: today.workout.revision })).json;
    expect(r.extraDay).toBe(true);
    expect((await call('POST', `/v1/me/days/${today.localDate}/reset`, {})).json.extraDay).toBe(false);
  });

  it('a dumbbell-only home plan with no floor work still pulls every upper day', async () => {
    const h = harness();
    seedCatalog(h);
    const acc = await addAccount(h);
    const body = { expectedRevision: 0, profile: { ...PROFILE.profile, experience: 'beginner', weekdays: [0, 2, 4], goals: ['muscle_gain'], primaryGoal: 'muscle_gain', startingPoint: null, sessionMinutes: 45, defaultSetting: 'home', baselineActivity: null },
      equipment: [{ setting: 'home', items: ['bodyweight', 'floor_mat', 'wall', 'chair', 'dumbbell'], bandLevels: { mini: [], long: [] } }], restrictions: [{ code: 'no_floor_work', duration: 'ongoing', note: null }] };
    expect((await h.call('PUT', '/v1/me/profile', { body, token: acc.token })).status).toBe(200);
    const program = JSON.parse((h.db.sqlite.prepare('SELECT body FROM programs').get() as { body: string }).body) as { slots: { title: string; items: { pattern: string }[]; omitted?: { pattern: string }[] }[] };
    for (const s of program.slots) {
      expect(s.items.some((i) => i.pattern === 'horizontal_pull' || i.pattern === 'vertical_pull'), s.title).toBe(true);
      expect((s.omitted ?? []).map((o) => o.pattern), s.title).not.toContain('vertical_pull');
    }
  });

  it('sets logged before a swap keep the earlier exercise name in History', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const today = (await call('GET', '/v1/me/today')).json;
    const start = (await call('POST', `/v1/me/days/${today.localDate}/start`, {})).json;
    const w = (await call('GET', '/v1/me/today')).json.workout;
    const it0 = w.items[0];
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { id: 'set_qa2_000010', itemKey: it0.key, exerciseId: it0.exerciseId, setIndex: 0, reps: 8, loadKg: 40, bandLevel: null, durationSeconds: null, rir: null, loggedAt: new Date().toISOString() })).status).toBe(200);
    const opts = (await call('GET', `/v1/me/days/${today.localDate}/swap-options?itemKey=${encodeURIComponent(it0.key)}`)).json;
    const swapped = (await call('POST', `/v1/me/days/${today.localDate}/swap`, { itemKey: it0.key, exerciseId: opts.options[0].id, expectedRevision: w.revision }));
    expect(swapped.status).toBe(200);
    const after = swapped.json.workout.items[0];
    expect(after.earlierNames[it0.exerciseId]).toBe(it0.name);
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { id: 'set_qa2_000011', itemKey: it0.key, exerciseId: after.exerciseId, setIndex: 1, reps: 8, loadKg: 40, bandLevel: null, durationSeconds: null, rir: null, loggedAt: new Date().toISOString() })).status).toBe(200);
    const hist = (await call('GET', '/v1/me/history')).json;
    expect(hist.items[0].exercises).toEqual([it0.name, after.name]);
  });
});
