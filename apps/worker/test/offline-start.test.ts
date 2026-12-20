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

  it('a start made before midnight and sent after it is kept on its own day', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.localDate as string;
    const y = new Date(Date.parse(today + 'T12:00:00Z') - 86_400_000).toISOString().slice(0, 10);
    expect((await h.call('POST', `/v1/me/days/${y}/start`, { token: acc.token, body: {} })).status).toBe(400);
    const r = await h.call('POST', `/v1/me/days/${y}/start`, { token: acc.token, body: { clientWorkoutId: 'wkt_lateevening01', startedAt: new Date(Date.now() - 3_600_000).toISOString() } });
    expect(r.status).toBe(200);
    const row = h.db.sqlite.prepare('SELECT local_date, snapshot FROM workouts WHERE id = ?').get('wkt_lateevening01') as { local_date: string; snapshot: string };
    expect(row.local_date).toBe(y);
    expect(JSON.parse(row.snapshot).localDate).toBe(y);
    // Two days back is still refused.
    const y2 = new Date(Date.parse(today + 'T12:00:00Z') - 2 * 86_400_000).toISOString().slice(0, 10);
    expect((await h.call('POST', `/v1/me/days/${y2}/start`, { token: acc.token, body: { clientWorkoutId: 'wkt_twodaysago0001' } })).status).toBe(400);
  });
});
