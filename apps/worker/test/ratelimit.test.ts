import { describe, expect, it } from 'vitest';
import { addAccount, harness, seedCatalog } from './helpers/harness.js';
import { ACCOUNT_LIMITS, consume, hourWindow, pruneCounters } from '../src/ratelimit.js';

describe('D1 counters', () => {
  it('consume takes slots up to the limit, per bucket and window', async () => {
    const h = harness();
    seedCatalog(h);
    const w = hourWindow();
    expect(await consume(h.env.DB, 'rl:x', w, 2)).toBe(true);
    expect(await consume(h.env.DB, 'rl:x', w, 2)).toBe(true);
    expect(await consume(h.env.DB, 'rl:x', w, 2)).toBe(false);
    expect(await consume(h.env.DB, 'rl:x', w + 1, 2)).toBe(true);
    expect(await consume(h.env.DB, 'rl:y', w, 2)).toBe(true);
    expect(await consume(h.env.DB, 'rl:z', w, 0)).toBe(false);
  });

  it('pruning drops windows older than a day', async () => {
    const h = harness();
    seedCatalog(h);
    const w = hourWindow();
    await consume(h.env.DB, 'rl:old', w - 30, 5);
    await consume(h.env.DB, 'rl:new', w, 5);
    await pruneCounters(h.env.DB);
    expect(h.db.sqlite.prepare('SELECT bucket FROM auth_failures').all()).toEqual([{ bucket: 'rl:new' }]);
  });
});

describe('per-account limits on /v1/me', () => {
  const fill = (h: ReturnType<typeof harness>, bucket: string, n: number) =>
    h.db.sqlite.prepare('INSERT INTO auth_failures (bucket, window_start, count) VALUES (?, ?, ?)').run(bucket, hourWindow(), n);

  it('writes share one hourly budget; reads other than Today are not limited', async () => {
    const h = harness();
    seedCatalog(h);
    const a = await addAccount(h);
    const b = await addAccount(h);
    fill(h, `rl:w:${a.id}`, ACCOUNT_LIMITS.writesPerHour - 1);
    expect((await h.call('POST', '/v1/me/hidden', { token: a.token, body: { exerciseId: 'ab_wheel_rollout' } })).status).toBe(200);
    const limited = await h.call('POST', '/v1/me/hidden', { token: a.token, body: { exerciseId: 'back_extension' } });
    expect(limited.status).toBe(429);
    expect(limited.json.error.code).toBe('rate_limited');
    expect(limited.json.error.retryAfterSeconds).toBeGreaterThan(0);
    expect((await h.call('DELETE', '/v1/me/hidden/ab_wheel_rollout', { token: a.token })).status).toBe(429);
    expect((await h.call('GET', '/v1/me/history', { token: a.token })).status).toBe(200);
    // Another account is unaffected.
    expect((await h.call('POST', '/v1/me/hidden', { token: b.token, body: { exerciseId: 'back_extension' } })).status).toBe(200);
  });

  it('GET /today has its own budget', async () => {
    const h = harness();
    seedCatalog(h);
    const a = await addAccount(h);
    fill(h, `rl:t:${a.id}`, ACCOUNT_LIMITS.todayPerHour);
    expect((await h.call('GET', '/v1/me/today', { token: a.token })).status).toBe(429);
    expect((await h.call('POST', '/v1/me/hidden', { token: a.token, body: { exerciseId: 'ab_wheel_rollout' } })).status).toBe(200);
  });

  it('counts per request', async () => {
    const h = harness();
    seedCatalog(h);
    const a = await addAccount(h);
    await h.call('GET', '/v1/me/today', { token: a.token });
    await h.call('GET', '/v1/me/today', { token: a.token });
    await h.call('POST', '/v1/me/hidden', { token: a.token, body: { exerciseId: 'ab_wheel_rollout' } });
    const rows = h.db.sqlite.prepare("SELECT bucket, count FROM auth_failures WHERE bucket LIKE 'rl:%' ORDER BY bucket").all();
    expect(rows).toEqual([{ bucket: `rl:t:${a.id}`, count: 2 }, { bucket: `rl:w:${a.id}`, count: 1 }]);
  });
});
