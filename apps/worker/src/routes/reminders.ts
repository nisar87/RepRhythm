import { Hono } from 'hono';
import { z } from 'zod';
import { nextDueUtc } from '@reprhythm/planning';
import type { AppEnv } from '../env.js';
import { isPushEndpoint, vapidPublicKey } from '../push.js';
import { inQuietPeriod, pushToAccount, vapidConfig } from '../reminders.js';
import { loadUserState } from '../state.js';
import { fail, newId, nowIso, parseBody } from '../util.js';

/** REM-01: reminders are off until the person turns them on. */
export const reminderRoutes = new Hono<AppEnv>();

const Time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const ReminderTime = Time.refine((t) => !inQuietPeriod(t), { message: 'Pick a time between 5:00 am and 10:00 pm' });

reminderRoutes.get('/reminders', async (c) => {
  const acc = c.get('account');
  const row = await c.env.DB.prepare('SELECT daily, missed_prompt, time, next_due_at FROM reminder_settings WHERE account_id = ?').bind(acc.id).first<{ daily: number; missed_prompt: number; time: string; next_due_at: string | null }>();
  const devices = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE account_id = ?').bind(acc.id).first<{ n: number }>();
  const v = vapidConfig(c.env);
  return c.json({
    daily: row?.daily === 1, missedPrompt: row?.missed_prompt === 1, time: row?.time ?? '18:00', nextDueAt: row?.next_due_at ?? null,
    devices: devices?.n ?? 0, publicKey: v ? vapidPublicKey(v.privateJwk) : null,
  });
});

reminderRoutes.put('/reminders', async (c) => {
  const body = await parseBody(c, z.object({ daily: z.boolean(), missedPrompt: z.boolean(), time: ReminderTime }));
  const acc = c.get('account');
  const s = await loadUserState(c.env, acc.id);
  if (!s.profile) fail(409, 'invalid_input', 'Finish setup first');
  const next = body.daily || body.missedPrompt ? nextDueUtc(body.time, s.profile!.timeZone, new Date()).toISOString() : null;
  await c.env.DB.prepare(
    `INSERT INTO reminder_settings (account_id, daily, missed_prompt, time, next_due_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(account_id) DO UPDATE SET daily = excluded.daily, missed_prompt = excluded.missed_prompt, time = excluded.time, next_due_at = excluded.next_due_at, updated_at = excluded.updated_at`,
  ).bind(acc.id, body.daily ? 1 : 0, body.missedPrompt ? 1 : 0, body.time, next, nowIso()).run();
  return c.json({ ok: true, nextDueAt: next });
});

const Subscription = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().min(80).max(120), auth: z.string().min(16).max(40) }) });

reminderRoutes.post('/push/subscriptions', async (c) => {
  const body = await parseBody(c, Subscription);
  if (!isPushEndpoint(body.endpoint, c.env.ENVIRONMENT === 'test')) fail(400, 'invalid_input', 'Not a push service address');
  const acc = c.get('account');
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM push_subscriptions WHERE account_id = ?').bind(acc.id).first<{ n: number }>();
  if ((n?.n ?? 0) >= 5) await c.env.DB.prepare('DELETE FROM push_subscriptions WHERE id = (SELECT id FROM push_subscriptions WHERE account_id = ? ORDER BY created_at LIMIT 1)').bind(acc.id).run();
  // A phone signed into another account hands its subscription to whoever is signed in now. It proves it is
  // the same browser by sending the same auth secret; knowing the endpoint alone moves nothing.
  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (id, account_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET account_id = excluded.account_id, p256dh = excluded.p256dh, auth = excluded.auth, fail_count = 0
     WHERE push_subscriptions.auth = excluded.auth OR push_subscriptions.account_id = excluded.account_id`,
  ).bind(newId('psh_'), acc.id, body.endpoint, body.keys.p256dh, body.keys.auth, nowIso()).run();
  return c.json({ ok: true });
});

reminderRoutes.delete('/push/subscriptions', async (c) => {
  const body = await parseBody(c, z.object({ endpoint: z.string().max(1000) }));
  await c.env.DB.prepare('DELETE FROM push_subscriptions WHERE account_id = ? AND endpoint = ?').bind(c.get('account').id, body.endpoint).run();
  return c.json({ ok: true });
});

reminderRoutes.post('/reminders/test', async (c) => {
  const acc = c.get('account');
  const since = new Date(Date.now() - 3600_000).toISOString();
  const n = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM reminder_dispatches WHERE account_id = ? AND kind = 'test' AND created_at >= ?").bind(acc.id, since).first<{ n: number }>();
  if ((n?.n ?? 0) >= 5) fail(429, 'rate_limited', 'That’s enough tests for now. Try again in an hour.');
  if (!vapidConfig(c.env)) fail(503, 'temporarily_unavailable', 'Reminders aren’t set up on this server yet.');
  const res = await pushToAccount(c.env, acc.id, 'test');
  await c.env.DB.prepare("INSERT INTO reminder_dispatches (slot_key, account_id, kind, status, created_at) VALUES (?, ?, 'test', ?, ?)").bind(newId('test_'), acc.id, res.sent ? 'sent' : 'no_device', nowIso()).run();
  return c.json(res);
});
