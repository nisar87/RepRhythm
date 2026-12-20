import { describe, expect, it } from 'vitest';
import { addAccount, harness } from './helpers/harness.js';

describe('admin usage', () => {
  it('sums this month’s calls and tokens; only admins can read it', async () => {
    const h = harness();
    const admin = await addAccount(h, { role: 'admin' });
    const user = await addAccount(h, { name: 'Sam' });
    const now = new Date().toISOString();
    const ins = h.db.sqlite.prepare("INSERT INTO generation_requests (id, account_id, kind, input_signature, status, model, outcome, input_tokens, output_tokens, created_at, updated_at, calls) VALUES (?, ?, 'program', 'sig', ?, 'm', null, ?, ?, ?, ?, ?)");
    ins.run('g1', user.id, 'succeeded', 1000, 500, now, now, 2);
    ins.run('g2', user.id, 'rejected', 800, 300, now, now, 1);
    ins.run('g3', user.id, 'succeeded', 9, 9, '2020-01-01T00:00:00Z', '2020-01-01T00:00:00Z', 1);
    expect((await h.call('GET', '/v1/admin/accounts/usage', { token: user.token })).status).toBe(403);
    const u = (await h.call('GET', '/v1/admin/accounts/usage', { token: admin.token })).json;
    expect(u.total).toEqual({ calls: 3, inputTokens: 1800, outputTokens: 800 });
    expect(u.byPerson).toEqual([{ label: null, preferred_name: 'Sam', calls: 3 }]);
    expect(u.caps.global).toBeGreaterThan(0);
  });
});
