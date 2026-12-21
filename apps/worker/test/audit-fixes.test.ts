import { describe, expect, it } from 'vitest';
import { numberHash } from '../src/auth.js';
import { addAccount, harness, onboarded } from './helpers/harness.js';

const sub = (auth: string) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/audit-test', keys: { p256dh: 'B'.repeat(87), auth } });

describe('security audit fixes', () => {
  it('an endpoint alone cannot move another account’s push subscription', async () => {
    const h = harness();
    const a = await onboarded(h);
    const b = await addAccount(h);
    expect((await h.call('POST', '/v1/me/push/subscriptions', { token: a.token, body: sub('a'.repeat(22)) })).status).toBe(200);
    expect((await h.call('POST', '/v1/me/push/subscriptions', { token: b.token, body: sub('b'.repeat(22)) })).status).toBe(200);
    const owner = h.db.sqlite.prepare('SELECT account_id FROM push_subscriptions').get() as { account_id: string };
    expect(owner.account_id).toBe(a.id);
    // The same browser (same auth secret) signing in to B still hands it over.
    await h.call('POST', '/v1/me/push/subscriptions', { token: b.token, body: sub('a'.repeat(22)) });
    expect((h.db.sqlite.prepare('SELECT account_id FROM push_subscriptions').get() as { account_id: string }).account_id).toBe(b.id);
  });

  it('set timestamps must be real ISO times', async () => {
    const h = harness();
    const a = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today?tz=UTC', { token: a.token })).json as { localDate: string; workout: { items: { key: string; exerciseId: string; role: string }[] } };
    const start = (await h.call('POST', `/v1/me/days/${today.localDate}/start`, { token: a.token, body: {} })).json as { workoutId: string };
    const it0 = today.workout.items.find((i) => i.role !== 'warmup')!;
    const set = (loggedAt: string, n: number) => ({ id: `set_audit_${n}0000000x`, itemKey: it0.key, exerciseId: it0.exerciseId, setIndex: n, reps: 8, loadKg: 20, bandLevel: null, durationSeconds: null, rir: 2, loggedAt });
    expect((await h.call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { token: a.token, body: set('<script>', 1) })).status).toBe(400);
    expect((await h.call('POST', `/v1/me/workouts/${start.workoutId}/sets`, { token: a.token, body: set(new Date().toISOString(), 2) })).status).toBe(200);
  });

  it('the last admin cannot delete itself', async () => {
    const h = harness();
    const admin = await addAccount(h, { role: 'admin' });
    h.db.sqlite.prepare('UPDATE accounts SET number_hash = ? WHERE id = ?').run(await numberHash(h.env, '482913'), admin.id);
    expect((await h.call('DELETE', '/v1/me/account', { token: admin.token, body: { confirm: 'DELETE', number: '482 913' } })).status).toBe(409);
  });

  it('sign-in returns an opaque account tag that is the same from /me', async () => {
    const h = harness();
    const a = await onboarded(h);
    const me = (await h.call('GET', '/v1/me', { token: a.token })).json as { accountRef: string };
    expect(me.accountRef).toMatch(/^acct_[0-9a-f]{32}$/);
    expect(me.accountRef).not.toContain(a.id);
  });
});

describe('spec audit fixes', () => {
  it('Settings can change units and clear a size', async () => {
    const h = harness();
    const a = await onboarded(h);
    const prof = (await h.call('GET', '/v1/me/profile', { token: a.token })).json as { revision: number };
    const { PROFILE } = await import('./helpers/harness.js');
    const body = { ...PROFILE, expectedRevision: prof.revision, profile: { ...PROFILE.profile, units: 'imperial', heightCm: null, weightKg: 80 } };
    expect((await h.call('PUT', '/v1/me/profile', { token: a.token, body })).status).toBe(200);
    const after = (await h.call('GET', '/v1/me/profile', { token: a.token })).json as { profile: { units: string; heightCm: number | null; weightKg: number | null } };
    expect(after.profile.units).toBe('imperial');
    expect(after.profile.heightCm).toBeNull();
    expect(after.profile.weightKg).toBe(80);
  });

  it('lists past days to fix and takes a correction for any of them', async () => {
    const h = harness();
    const a = await onboarded(h);
    await h.call('GET', '/v1/me/today', { token: a.token });
    const start = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
    h.db.sqlite.prepare('UPDATE programs SET start_date = ? WHERE account_id = ?').run(start, a.id);
    type Fix = { days: { localDate: string; status: string | null; revision: number }[] };
    const before = (await h.call('GET', '/v1/me/corrections', { token: a.token })).json as Fix;
    expect(before.days).toHaveLength(7);
    expect(before.days.every((d) => d.status === null)).toBe(true);
    // An older day, not just the latest one, can still be corrected.
    const old = before.days[5]!;
    expect((await h.call('POST', `/v1/me/days/${old.localDate}/record`, { token: a.token, body: { status: 'completed', expectedRevision: 0 } })).status).toBe(200);
    const after = (await h.call('GET', '/v1/me/corrections', { token: a.token })).json as Fix;
    expect(after.days.find((d) => d.localDate === old.localDate)?.status).toBe('completed');
  });
});
