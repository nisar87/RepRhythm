import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

type View = { localDate: string; state: string; workout: { id: string; status: string; revision: number; items: { key: string; exerciseId: string }[] } | null };

describe('undoing a day started or skipped by mistake (audit B4/B5)', () => {
  it('a skipped day can be trained after all', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    expect((await h.call('POST', `/v1/me/days/${t.localDate}/record`, { token: acc.token, body: { status: 'skipped' } })).status).toBe(200);
    const skipped = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    expect(skipped.state).toBe('rest');
    expect(skipped.workout?.status).toBe('skipped');
    const back = await h.call('POST', `/v1/me/days/${t.localDate}/reset`, { token: acc.token, body: {} });
    expect(back.status).toBe(200);
    expect((back.json as View).state).toBe('workout');
  });

  it('a start with nothing logged can be cancelled; with a set logged it cannot', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    await h.call('POST', `/v1/me/days/${t.localDate}/start`, { token: acc.token, body: {} });
    const cancel = await h.call('POST', `/v1/me/days/${t.localDate}/reset`, { token: acc.token, body: {} });
    expect(cancel.status).toBe(200);
    expect((cancel.json as View).state).toBe('workout');

    await h.call('POST', `/v1/me/days/${t.localDate}/start`, { token: acc.token, body: {} });
    const v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    const it0 = v.workout!.items[0]!;
    await h.call('POST', `/v1/me/workouts/${v.workout!.id}/sets`, { token: acc.token, body: { id: 'set_undo_test_1', itemKey: it0.key, exerciseId: it0.exerciseId, setIndex: 0, reps: 8, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() } });
    expect((await h.call('POST', `/v1/me/days/${t.localDate}/reset`, { token: acc.token, body: {} })).status).toBe(409);
  });

  it('finishing with nothing logged saves the day as skipped', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    await h.call('POST', `/v1/me/days/${t.localDate}/start`, { token: acc.token, body: {} });
    const v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    const f = await h.call('POST', `/v1/me/workouts/${v.workout!.id}/finish`, { token: acc.token, body: { status: 'partial', effort: null } });
    expect((f.json as { status: string }).status).toBe('skipped');
  });
});
