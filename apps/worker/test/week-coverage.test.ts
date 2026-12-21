/** This week's coverage: logged working sets per muscle against the plan, counted like the finish card. */
import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('GET /me/week', () => {
  it('starts empty, then counts a finished workout exactly like its finish card', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const before = (await call('GET', '/v1/me/week')).json;
    expect(before.sessions.done).toBe(0);
    expect(before.sessions.planned).toBeGreaterThan(0);
    expect(before.muscles.length).toBeGreaterThan(0);
    for (const m of before.muscles) expect(m.done).toBe(0);
    // Every planned major muscle has a weekly target.
    expect(before.muscles.some((m: { planned: number }) => m.planned > 0)).toBe(true);

    const date = (await call('GET', '/v1/me/today')).json.localDate;
    const start = (await call('POST', `/v1/me/days/${date}/start`, {})).json;
    const items = (await call('GET', '/v1/me/today')).json.workout.items.filter((i: { role: string }) => i.role !== 'warmup' && i.role !== 'conditioning');
    let n = 0;
    for (const it of items.slice(0, 2)) for (let k = 0; k < 2; k++)
      expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { id: `set_wk_${String(n++).padStart(6, '0')}`, itemKey: it.key, exerciseId: it.exerciseId, setIndex: k, reps: 10, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() })).status).toBe(200);
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/finish`, { status: 'partial', effort: 'about_right' })).status).toBe(200);

    const card = new Map((await call('GET', '/v1/me/today')).json.workout.musclesTrained.map((m: { target: string; sets: number }) => [m.target, m.sets]));
    const week = (await call('GET', '/v1/me/week')).json;
    expect(week.sessions.done).toBe(1);
    // Today's session is done, so one fewer is left this week (a missed day is never added back).
    expect(week.sessions.left).toBe(before.sessions.left - 1);
    for (const m of week.muscles) expect(m.done).toBe(card.get(m.target) ?? 0);
    expect(week.muscles.some((m: { done: number }) => m.done > 0)).toBe(true);
  });

});
