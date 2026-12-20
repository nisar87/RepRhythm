import { describe, expect, it } from 'vitest';
import { pruneSessions, SESSION_IDLE_DAYS } from '../src/auth.js';
import { randomToken, sha256Hex } from '../src/util.js';
import { addAccount, harness } from './helpers/harness.js';

async function secondPhone(h: ReturnType<typeof harness>, accountId: string): Promise<string> {
  const token = randomToken();
  const now = new Date().toISOString();
  h.db.sqlite.prepare('INSERT INTO device_sessions (token_hash, account_id, created_at, last_seen_at) VALUES (?, ?, ?, ?)').run(await sha256Hex(token), accountId, now, now);
  return token;
}

describe('device sessions', () => {
  it('sign out other phones keeps this one', async () => {
    const h = harness();
    const acc = await addAccount(h);
    const other = await secondPhone(h, acc.id);
    expect((await h.call('GET', '/v1/me/devices', { token: acc.token })).json.signedIn).toBe(2);
    const res = await h.call('POST', '/v1/me/sign-out-others', { token: acc.token });
    expect(res.json.signedOut).toBe(1);
    expect((await h.call('GET', '/v1/me', { token: other })).status).toBe(401);
    expect((await h.call('GET', '/v1/me', { token: acc.token })).status).toBe(200);
    expect((await h.call('GET', '/v1/me/devices', { token: acc.token })).json.signedIn).toBe(1);
  });

  it('a phone idle past the limit must sign in again, and old sessions are pruned', async () => {
    const h = harness();
    const acc = await addAccount(h);
    const old = new Date(Date.now() - (SESSION_IDLE_DAYS + 1) * 86_400_000).toISOString();
    h.db.sqlite.prepare('UPDATE device_sessions SET last_seen_at = ? WHERE account_id = ?').run(old, acc.id);
    expect((await h.call('GET', '/v1/me', { token: acc.token })).status).toBe(401);
    await pruneSessions(h.env.DB, Date.now() + 31 * 86_400_000);
    expect((h.db.sqlite.prepare('SELECT COUNT(*) AS n FROM device_sessions').get() as { n: number }).n).toBe(0);
  });
});
