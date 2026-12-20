import { describe, expect, it } from 'vitest';
import { addAccount, harness, onboarded } from './helpers/harness.js';

describe('query and path validation on user routes', () => {
  it('an unknown ?tz= is a 400, not a 500', async () => {
    const h = harness();
    const acc = await onboarded(h);
    for (const tz of ['Not/AZone', 'Mars/Olympus_Mons', 'x'.repeat(80)]) {
      const res = await h.call('GET', `/v1/me/today?tz=${encodeURIComponent(tz)}`, { token: acc.token });
      expect(res.status).toBe(400);
      expect(res.json.error.code).toBe('invalid_input');
    }
    expect((await h.call('GET', '/v1/me/today?tz=Asia%2FKarachi', { token: acc.token })).json.timeZone).toBe('Asia/Karachi');
    expect((await h.call('GET', '/v1/me/today?tz=', { token: acc.token })).status).toBe(200);
    expect((await h.call('GET', '/v1/me/today', { token: acc.token })).status).toBe(200);
  });

  it('history: limit and before are checked (a negative LIMIT would mean no limit in SQLite)', async () => {
    const h = harness();
    const acc = await addAccount(h);
    expect((await h.call('GET', '/v1/me/history?limit=-5', { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/me/history?limit=abc', { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/me/history?limit=31', { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/me/history?before=yesterday', { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/me/history?limit=5&before=2026-12-01', { token: acc.token })).status).toBe(200);
    expect((await h.call('GET', '/v1/me/history', { token: acc.token })).status).toBe(200);
  });

  it('swap and pain options need a sane itemKey', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const date = (await h.call('GET', '/v1/me/today', { token: acc.token })).json.localDate;
    expect((await h.call('GET', `/v1/me/days/${date}/swap-options`, { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', `/v1/me/days/${date}/swap-options?itemKey=${'k'.repeat(41)}`, { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', `/v1/me/days/${date}/swap-options?itemKey=a&missing=${'x'.repeat(401)}`, { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', `/v1/me/days/${date}/pain-options`, { token: acc.token })).status).toBe(400);
  });

  it('unknown equipment setting and bad body-log date are 400s', async () => {
    const h = harness();
    const acc = await addAccount(h);
    expect((await h.call('PUT', '/v1/me/equipment/moon', { token: acc.token, body: { items: ['bodyweight'], bandLevels: { mini: [], long: [] } } })).status).toBe(400);
    expect((await h.call('DELETE', '/v1/me/body-logs/notadate', { token: acc.token })).status).toBe(400);
    expect((await h.call('GET', `/v1/me/progress/${'e'.repeat(81)}`, { token: acc.token })).status).toBe(400);
  });

  it('review queue paging is validated', async () => {
    const h = harness();
    const rev = await addAccount(h, { role: 'reviewer' });
    expect((await h.call('GET', '/v1/review/queue?limit=-1', { token: rev.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/review/queue?offset=-1', { token: rev.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/review/queue?status=bogus', { token: rev.token })).status).toBe(400);
    expect((await h.call('GET', '/v1/review/queue?status=pending&limit=10&offset=0&setting=gym', { token: rev.token })).status).toBe(200);
  });
});
