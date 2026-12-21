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

describe('QA audit fixes', () => {
  it('a correction cannot record a day before the plan started', async () => {
    const h = harness();
    const a = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today?tz=UTC', { token: a.token })).json as { localDate: string };
    h.db.sqlite.prepare('UPDATE programs SET start_date = ? WHERE account_id = ?').run(today.localDate, a.id);
    const yesterday = new Date(Date.parse(today.localDate) - 864e5).toISOString().slice(0, 10);
    const r = await h.call('POST', `/v1/me/days/${yesterday}/record`, { token: a.token, body: { status: 'completed', expectedRevision: 0 } });
    expect(r.status).toBe(400);
    expect((r.json as { error: { message: string } }).error.message).toMatch(/before your plan started/);
  });

  it('an exercise swapped out today is never offered again as a replacement', async () => {
    const h = harness();
    const a = await onboarded(h);
    const t = (await h.call('GET', '/v1/me/today?tz=UTC', { token: a.token })).json as { localDate: string; workout: { revision: number; items: { key: string; exerciseId: string; role: string }[] } };
    await h.call('POST', `/v1/me/days/${t.localDate}/start`, { token: a.token, body: {} });
    const item = t.workout.items.find((i) => i.role !== 'warmup')!;
    const opts = (await h.call('GET', `/v1/me/days/${t.localDate}/swap-options?itemKey=${encodeURIComponent(item.key)}`, { token: a.token })).json as { options: { id: string }[] };
    expect(opts.options.length).toBeGreaterThan(0);
    const rev = ((await h.call('GET', '/v1/me/today', { token: a.token })).json as { workout: { revision: number } }).workout.revision;
    expect((await h.call('POST', `/v1/me/days/${t.localDate}/swap`, { token: a.token, body: { itemKey: item.key, exerciseId: opts.options[0]!.id, expectedRevision: rev } })).status).toBe(200);
    const swapAgain = (await h.call('GET', `/v1/me/days/${t.localDate}/swap-options?itemKey=${encodeURIComponent(item.key)}`, { token: a.token })).json as { options: { id: string }[] };
    const pain = (await h.call('GET', `/v1/me/days/${t.localDate}/pain-options?itemKey=${encodeURIComponent(item.key)}`, { token: a.token })).json as { options: { id: string }[] };
    expect(swapAgain.options.map((o) => o.id)).not.toContain(item.exerciseId);
    expect(pain.options.map((o) => o.id)).not.toContain(item.exerciseId);
  });

  it('a bad number gets plain words, not schema text', async () => {
    const h = harness();
    const a = await onboarded(h);
    const today = (await h.call('GET', '/v1/me/today?tz=UTC', { token: a.token })).json as { localDate: string };
    const r = await h.call('PUT', `/v1/me/body-logs/${today.localDate}`, { token: a.token, body: { weightKg: -5, waistCm: null } });
    expect(r.status).toBe(400);
    const msg = (r.json as { error: { message: string } }).error.message;
    expect(msg).toBe('Check the weight and try again.');
    expect(msg).not.toMatch(/weightKg|Too small/);
  });

  it('a movement the kit cannot do is listed as left out, never dropped silently', async () => {
    const h = harness();
    const { seedCatalog, addAccount: add, PROFILE } = await import('./helpers/harness.js');
    seedCatalog(h);
    const acc = await add(h);
    const body = { expectedRevision: 0, profile: { ...PROFILE.profile, defaultSetting: 'home', sessionMinutes: 45 },
      equipment: [{ setting: 'home', items: ['bodyweight', 'wall'], bandLevels: { mini: [], long: [] } }], restrictions: [{ code: 'no_floor_work', duration: 'ongoing', note: null }] };
    expect((await h.call('PUT', '/v1/me/profile', { body, token: acc.token })).status).toBe(200);
    const program = JSON.parse((h.db.sqlite.prepare('SELECT body FROM programs').get() as { body: string }).body) as { slots: { slotCode: string; omitted?: { pattern: string }[] }[] };
    const omitted = program.slots.flatMap((s) => (s.omitted ?? []).map((o) => ({ slot: s.slotCode, ...o })));
    expect(omitted.length).toBeGreaterThan(0);
    const t = (await h.call('GET', '/v1/me/today?tz=UTC', { token: acc.token })).json as { workout: { droppedItems: { key: string; name: string; reason: string }[] } };
    const slot0 = program.slots[0]!;
    expect(t.workout.droppedItems.filter((d) => d.key.startsWith(`${slot0.slotCode}.omitted`))).toHaveLength(slot0.omitted?.length ?? 0);
  });
});
