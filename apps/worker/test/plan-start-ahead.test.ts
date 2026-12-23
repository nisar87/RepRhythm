import { describe, expect, it } from 'vitest';
import { harness, onboarded } from './helpers/harness.js';

type View = { localDate: string; state: string; nextTraining: { localDate: string; title: string } | null };

describe('a plan that starts a few days ahead', () => {
  it('days before the start are rest, and the next workout is on the start day', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const t = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    const start = new Date(`${t.localDate}T12:00:00Z`); start.setUTCDate(start.getUTCDate() + 3);
    const startDate = start.toISOString().slice(0, 10);
    await h.env.DB.prepare("UPDATE programs SET start_date = ? WHERE status = 'active'").bind(startDate).run();
    const v = (await h.call('GET', '/v1/me/today', { token: acc.token })).json as View;
    expect(v.state).toBe('rest');
    expect(v.nextTraining!.localDate >= startDate).toBe(true);
  });
});
