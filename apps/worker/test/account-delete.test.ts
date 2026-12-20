import { describe, expect, it } from 'vitest';
import { numberHash } from '../src/auth.js';
import { harness, onboarded } from './helpers/harness.js';

describe('account deletion and export', () => {
  it('needs the account number, limits wrong tries, then removes everything', async () => {
    const h = harness();
    const acc = await onboarded(h);
    h.db.sqlite.prepare('UPDATE accounts SET number_hash = ? WHERE id = ?').run(await numberHash(h.env, '482913'), acc.id);
    await h.call('GET', '/v1/me/today', { token: acc.token });

    expect((await h.call('DELETE', '/v1/me/account', { token: acc.token, body: { confirm: 'DELETE' } })).status).toBe(400);
    expect((await h.call('DELETE', '/v1/me/account', { token: acc.token, body: { confirm: 'DELETE', number: '111 111' } })).status).toBe(403);

    const exp = (await h.call('GET', '/v1/me/export', { token: acc.token })).json;
    for (const k of ['profile', 'workouts', 'dayChanges', 'planDesignAttempts', 'signedInPhones', 'reminderDevices']) expect(exp).toHaveProperty(k);
    expect(JSON.stringify(exp)).not.toMatch(/number_hash|token_hash|endpoint|p256dh/);

    expect((await h.call('DELETE', '/v1/me/account', { token: acc.token, body: { confirm: 'DELETE', number: '482 913' } })).json.deleted).toBe(true);
    const left = h.db.sqlite.prepare("SELECT (SELECT COUNT(*) FROM accounts WHERE id = ?) + (SELECT COUNT(*) FROM profiles WHERE account_id = ?) + (SELECT COUNT(*) FROM device_sessions WHERE account_id = ?) + (SELECT COUNT(*) FROM programs WHERE account_id = ?) AS n").get(acc.id, acc.id, acc.id, acc.id) as { n: number };
    expect(left.n).toBe(0);
    expect((await h.call('GET', '/v1/me', { token: acc.token })).status).toBe(401);
  });

  it('five wrong numbers in an hour, then it waits', async () => {
    const h = harness();
    const acc = await onboarded(h);
    for (let i = 0; i < 5; i++) expect((await h.call('DELETE', '/v1/me/account', { token: acc.token, body: { confirm: 'DELETE', number: '000 000' } })).status).toBe(403);
    expect((await h.call('DELETE', '/v1/me/account', { token: acc.token, body: { confirm: 'DELETE', number: '000 000' } })).status).toBe(429);
  });
});
