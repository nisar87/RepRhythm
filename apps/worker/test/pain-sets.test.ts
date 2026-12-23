import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

type Item = { key: string; exerciseId: string; name: string; sets: number; notes: string[] };
type View = { localDate: string; workout: { id: string; revision: number; items: Item[] } };

describe('This hurts after a set: the replacement does the sets still to go (UX audit B2)', () => {
  it('3 planned, 1 done → replacement has 2', async () => {
    const h = harness();
    const acc = await onboarded(h);
    let v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    await h.call('POST', `/v1/me/days/${v.localDate}/start`, { token: acc.token, body: {} });
    v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    const it0 = v.workout.items.find((i) => i.sets >= 3)!;
    await h.call('POST', `/v1/me/workouts/${v.workout.id}/sets`, { token: acc.token, body: { id: 'set_pain_sets_01', itemKey: it0.key, exerciseId: it0.exerciseId, setIndex: 0, reps: 8, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() } });
    const po = (await h.call('GET', `/v1/me/days/${v.localDate}/pain-options?itemKey=${it0.key}`, { token: acc.token })).json as { options: { id: string }[] };
    v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    console.log('before pain', v.workout.items.find((i) => i.key === it0.key)!.sets);
    const r = await h.call('POST', `/v1/me/days/${v.localDate}/pain`, { token: acc.token, body: { itemKey: it0.key, action: 'replace', replacementId: po.options[0]!.id, expectedRevision: v.workout.revision } });
    expect(r.status).toBe(200);
    const x = (r.json as View).workout.items.find((i) => i.key === it0.key)!;
    expect(x.exerciseId).toBe(po.options[0]!.id);
    expect(x.sets).toBe(it0.sets - 1);
  });
});
