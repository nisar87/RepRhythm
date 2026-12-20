/**
 * A15 at runtime: with a Claude key configured and the SDK replaced by a
 * recorder, the routine flows (today, adapt/shorten, swap, start, log, finish,
 * record) construct no client and make no call.
 */
import { describe, expect, it, vi } from 'vitest';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));

const { harness, onboarded } = await import('./helpers/harness.js');

describe('A15 routine flows make zero Claude calls', () => {
  it('today, shorten, swap, start, log, finish and record', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'test-key' });
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    let today = (await call('GET', '/v1/me/today')).json;
    const date = today.localDate;
    expect((await call('POST', `/v1/me/days/${date}/adapt`, { minutesCap: 30, expectedRevision: 0 })).status).toBe(200);
    today = (await call('GET', '/v1/me/today')).json;
    const item = today.workout.items[0];
    const opts = (await call('GET', `/v1/me/days/${date}/swap-options?itemKey=${encodeURIComponent(item.key)}`)).json;
    expect(opts.options.length).toBeGreaterThan(0);
    {
      expect((await call('POST', `/v1/me/days/${date}/swap`, { itemKey: item.key, exerciseId: opts.options[0].id, expectedRevision: 1 })).status).toBe(200);
    }
    const start = (await call('POST', `/v1/me/days/${date}/start`, {})).json;
    today = (await call('GET', '/v1/me/today')).json;
    const it0 = today.workout.items[0];
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { id: 'set_a15_000001', itemKey: it0.key, exerciseId: it0.exerciseId, setIndex: 0, reps: 8, loadKg: 40, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: new Date().toISOString() })).status).toBe(200);
    expect((await call('POST', `/v1/me/workouts/${start.workoutId}/finish`, { status: 'completed', effort: 'about_right' })).status).toBe(200);
    expect((await call('POST', `/v1/me/days/${date}/record`, { status: 'partial' })).status).toBe(200);
    await Promise.all(h.waits);
    expect(fake.ctorOptions).toHaveLength(0);
    expect(fake.calls).toHaveLength(0);
    expect(h.db.sqlite.prepare('SELECT COUNT(*) AS n FROM generation_requests').get()).toEqual({ n: 0 });
  });
});
