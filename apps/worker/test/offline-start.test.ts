import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('start with an id made on the phone', () => {
  it('uses the phone id and start time; a second phone gets the same workout', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const date = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.localDate;
    const startedAt = new Date(Date.now() - 20 * 60_000).toISOString();
    const a = await h.call('POST', `/v1/me/days/${date}/start`, { token: acc.token, body: { clientWorkoutId: 'wkt_phoneabc12345', startedAt } });
    expect(a.json.workoutId).toBe('wkt_phoneabc12345');
    const row = h.db.sqlite.prepare('SELECT started_at FROM workouts WHERE id = ?').get('wkt_phoneabc12345') as { started_at: string };
    expect(row.started_at).toBe(startedAt);
    const b = await h.call('POST', `/v1/me/days/${date}/start`, { token: acc.token, body: { clientWorkoutId: 'wkt_otherphone999' } });
    expect(b.json.workoutId).toBe('wkt_phoneabc12345');
  });
  it('rejects a malformed id and ignores a future start time', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const date = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.localDate;
    expect((await h.call('POST', `/v1/me/days/${date}/start`, { token: acc.token, body: { clientWorkoutId: "x'; DROP" } })).status).toBe(400);
    const r = await h.call('POST', `/v1/me/days/${date}/start`, { token: acc.token, body: { clientWorkoutId: 'wkt_phoneabc12345', startedAt: new Date(Date.now() + 86_400_000).toISOString() } });
    const row = h.db.sqlite.prepare('SELECT started_at FROM workouts WHERE id = ?').get(r.json.workoutId) as { started_at: string };
    expect(Date.parse(row.started_at)).toBeLessThanOrEqual(Date.now());
  });
});
