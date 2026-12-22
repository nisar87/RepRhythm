import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

describe('a workout left open (final audit S1)', () => {
  it('is closed after a day, so today can start', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t0 = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as { localDate: string; workout: { id: string } | null };
    const start = await h.call('POST', `/v1/me/days/${t0.localDate}/start`, { token: acc.token, body: {} });
    expect(start.status).toBe(200);
    // Move the workout three days back, as if it were never finished.
    const d = new Date(`${t0.localDate}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 3);
    const old = d.toISOString().slice(0, 10);
    h.db.sqlite.prepare('UPDATE workouts SET local_date = ? WHERE account_id = ?').run(old, acc.id);
    const t1 = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as { state: string; workout: { localDate: string } | null };
    expect(t1.workout?.localDate ?? t0.localDate).not.toBe(old);
    const row = h.db.sqlite.prepare('SELECT status FROM workouts WHERE local_date = ? AND account_id = ?').get(old, acc.id) as { status: string };
    expect(row.status).toBe('skipped');
  });
});
