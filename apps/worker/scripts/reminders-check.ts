/**
 * Local end-to-end check of reminders (REM-01/02) through the real cron path:
 * a stand-in push service on 127.0.0.1 decrypts what the Worker sends.
 * Needs `wrangler dev --local --test-scheduled` with ENVIRONMENT=test.
 *   N="481 347" tsx scripts/reminders-check.ts
 */
import { createServer } from 'node:http';
import { createECDH, randomBytes } from 'node:crypto';
import { execSync } from 'node:child_process';
// @ts-expect-error no types
import ece from 'http_ece';

const BASE = 'http://localhost:8787';
let failures = 0;
const check = (c: boolean, l: string) => { console.log(`${c ? 'PASS' : 'FAIL'}  ${l}`); if (!c) failures++; };
const sql = (q: string) => execSync(`npx wrangler d1 execute DB --local --command "${q}"`, { stdio: 'pipe' }).toString();

const ua = createECDH('prime256v1');
ua.generateKeys();
const auth = randomBytes(16);
const received: { title: string; body: string; headers: Record<string, unknown> }[] = [];
const server = createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const text = ece.decrypt(Buffer.concat(chunks), { version: 'aes128gcm', privateKey: ua, authSecret: auth }).toString('utf8');
    received.push({ ...JSON.parse(text), headers: req.headers });
    res.writeHead(201).end();
  });
});
await new Promise<void>((r) => server.listen(9911, '127.0.0.1', r));

const call = async (method: string, path: string, body?: unknown, token?: string) => {
  const r = await fetch(`${BASE}/v1${path}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, json: (await r.json().catch(() => null)) as any };
};
const tick = async () => { await fetch(`${BASE}/__scheduled?cron=*/15+*+*+*+*`); await new Promise((r) => setTimeout(r, 1500)); };

const token = (await call('POST', '/auth/enter', { number: process.env.N })).json.token as string;
const me = (await call('GET', '/me/today', undefined, token)).json;
const acc = sql("SELECT account_id FROM device_sessions ORDER BY created_at DESC LIMIT 1").match(/"account_id": "([^"]+)"/)![1]!;
const date = me.localDate as string;
// Start clean for today.
sql(`DELETE FROM set_logs WHERE workout_id IN (SELECT id FROM workouts WHERE account_id='${acc}' AND local_date='${date}'); DELETE FROM workouts WHERE account_id='${acc}' AND local_date='${date}'; DELETE FROM reminder_dispatches WHERE account_id='${acc}'; DELETE FROM push_subscriptions WHERE account_id='${acc}'`);

const off = (await call('GET', '/me/reminders', undefined, token)).json;
check(off.daily === false && off.missedPrompt === false && off.nextDueAt === null, 'reminders are off until turned on');
check(typeof off.publicKey === 'string' && off.publicKey.length > 80, 'server offers a VAPID public key');
const bad = await call('POST', '/me/push/subscriptions', { endpoint: 'http://10.0.0.1/x', keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } }, token);
check(bad.status === 400, 'rejects a non push-service address');
await call('POST', '/me/push/subscriptions', { endpoint: 'http://127.0.0.1:9911/sub', keys: { p256dh: ua.getPublicKey('base64url'), auth: auth.toString('base64url') } }, token);
const put = await call('PUT', '/me/reminders', { daily: true, missedPrompt: false, time: '18:00' }, token);
check(put.status === 200 && new Date(put.json.nextDueAt) > new Date(), 'turning on schedules the next 6 pm local');

// Make sure today is a training day (rest days must not get reminders: checked below first).
const view = (await call('GET', '/me/today', undefined, token)).json;
const past = new Date(Date.now() - 60_000).toISOString();
if (view.state === 'rest') {
  sql(`UPDATE reminder_settings SET next_due_at='${past}' WHERE account_id='${acc}'`);
  await tick();
  check(received.length === 0, 'no reminder on a rest day');
  sql(`DELETE FROM reminder_dispatches WHERE account_id='${acc}'`);
  await call('POST', `/me/days/${date}/adapt`, { trainAnyway: true, expectedRevision: 0 }, token);
}
sql(`UPDATE reminder_settings SET next_due_at='${past}' WHERE account_id='${acc}'`);
await tick();
check(received.length === 1 && received[0]!.body === 'Today’s workout is ready when you are.', `training day: one generic reminder delivered and decrypted (${received.length})`);
check(received[0]?.headers['content-encoding'] === 'aes128gcm' && String(received[0]?.headers.authorization).startsWith('vapid t='), 'sent with aes128gcm and VAPID');
const next = sql(`SELECT next_due_at FROM reminder_settings WHERE account_id='${acc}'`).match(/"next_due_at": "([^"]+)"/)![1]!;
check(new Date(next) > new Date(), 'next reminder moved to the following 6 pm');

// Same day again (e.g. a re-run or the time changed): never twice.
sql(`UPDATE reminder_settings SET next_due_at='${past}' WHERE account_id='${acc}'`);
await tick();
check(received.length === 1, 'no duplicate for the same day');

// Stale: more than 90 minutes late is dropped.
sql(`DELETE FROM reminder_dispatches WHERE account_id='${acc}'; UPDATE reminder_settings SET next_due_at='${new Date(Date.now() - 3 * 3600_000).toISOString()}' WHERE account_id='${acc}'`);
await tick();
check(received.length === 1, 'a reminder 3 hours late is dropped, not sent stale');

// Done today: no reminder.
sql(`DELETE FROM reminder_dispatches WHERE account_id='${acc}'`);
await call('POST', `/me/days/${date}/start`, {}, token);
const w = (await call('GET', '/me/today', undefined, token)).json.workout;
await call('POST', `/me/workouts/${w.id}/finish`, { status: 'partial', effort: null }, token);
sql(`UPDATE reminder_settings SET next_due_at='${past}' WHERE account_id='${acc}'`);
await tick();
check(received.length === 1, 'no reminder once today is done');

// Test button and turning off.
const t = await call('POST', '/me/reminders/test', {}, token);
check(t.json?.sent === 1 && received.at(-1)?.body.startsWith('Reminders are on'), 'Send a test delivers the sample text');
await call('PUT', '/me/reminders', { daily: false, missedPrompt: false, time: '18:00' }, token);
check((await call('GET', '/me/reminders', undefined, token)).json.nextDueAt === null, 'turning off clears the schedule');

// A push service saying the subscription is gone removes it.
server.close();
const gone = createServer((_q, s) => s.writeHead(410).end());
await new Promise<void>((r) => gone.listen(9911, '127.0.0.1', r));
await call('POST', '/me/reminders/test', {}, token);
check((await call('GET', '/me/reminders', undefined, token)).json.devices === 0, 'a gone subscription (410) is removed');
gone.close();

for (const r of received) check(!/kcal|weight|goal|glute|pain|blood|\d/i.test(`${r.title} ${r.body}`), `lock-screen text is generic: "${r.body}"`);
console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
process.exit(failures ? 1 : 0);
