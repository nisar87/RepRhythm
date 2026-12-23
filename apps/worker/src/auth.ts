/**
 * Account-number sign-in (D-01).
 * - The number is never stored; only HMAC(pepper, digits).
 * - Wrong numbers count against a tight per-IP and global hourly budget (6-digit codes).
 * - A device keeps a random session token (stored hashed).
 */
import { Hono, type MiddlewareHandler } from 'hono';
import { z } from 'zod';
import { formatAccountNumber, generateAccountNumber, isValidAccountNumber, normalizeAccountNumber, PreferredName } from '@reprhythm/contracts';
import type { AppEnv, AuthedAccount, Env } from './env.js';
import { fail, hmacHex, newId, nowIso, parseBody, randomToken, sha256Hex } from './util.js';
import { generationCaps, monthStart } from './service.js';

// 6-digit codes: keep wrong guesses scarce. Phones already signed in are unaffected.
export const MAX_FAILURES_PER_IP_HOUR = 5;
export const MAX_FAILURES_GLOBAL_HOUR = 30;

const hourNow = () => Math.floor(Date.now() / 3_600_000);

/**
 * Takes a guess slot before the number is checked, in one statement per bucket, so guesses sent
 * at once cannot all slip past the limit (they used to be counted only after the lookup).
 */
export async function claimGuess(db: D1Database, bucket: string, limit: number): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO auth_failures (bucket, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(bucket, window_start) DO UPDATE SET count = count + 1 WHERE auth_failures.count < ?
       RETURNING count`,
    )
    .bind(bucket, hourNow(), limit)
    .first<{ count: number }>();
  return !!row;
}

/** A correct number gives its slots back: only wrong guesses count. */
export async function releaseGuess(db: D1Database, buckets: string[]): Promise<void> {
  const h = hourNow();
  await db.batch(buckets.map((b) => db.prepare('UPDATE auth_failures SET count = MAX(0, count - 1) WHERE bucket = ? AND window_start = ?').bind(b, h)));
}

/** IPv6 addresses are grouped by their /64: one connection holds a whole /64. */
export function ipKey(ip: string | undefined): string {
  if (!ip) return 'unknown';
  if (!ip.includes(':')) return ip;
  const [head] = ip.split('::');
  const groups = head!.split(':').filter(Boolean);
  const full = ip.includes('::') ? [...groups, '0', '0', '0', '0'].slice(0, 4) : ip.split(':').slice(0, 4);
  return `${full.map((g) => g.toLowerCase()).join(':')}::/64`;
}

async function recordFailure(db: D1Database, buckets: string[]): Promise<void> {
  const h = hourNow();
  await db.batch([
    ...buckets.map((b) =>
      db.prepare('INSERT INTO auth_failures (bucket, window_start, count) VALUES (?, ?, 1) ON CONFLICT(bucket, window_start) DO UPDATE SET count = count + 1').bind(b, h),
    ),
    db.prepare('DELETE FROM auth_failures WHERE window_start < ?').bind(h - 24),
  ]);
}

export async function numberHash(env: Env, digits: string): Promise<string> {
  if (!env.ACCOUNT_PEPPER || env.ACCOUNT_PEPPER.length < 32) fail(503, 'temporarily_unavailable', 'Sign-in is not configured');
  return hmacHex(env.ACCOUNT_PEPPER, `rr-account-v2:${digits}`);
}

/**
 * Opaque, stable device tag for an account: phones use it to keep one account's
 * queued writes apart from another's. It reveals neither the number nor the id.
 */
export async function accountRef(env: Env, accountId: string): Promise<string> {
  if (!env.ACCOUNT_PEPPER || env.ACCOUNT_PEPPER.length < 32) fail(503, 'temporarily_unavailable', 'Sign-in is not configured');
  return 'acct_' + (await hmacHex(env.ACCOUNT_PEPPER, `rr-ref-v1:${accountId}`)).slice(0, 32);
}

async function issueSession(db: D1Database, accountId: string): Promise<string> {
  const token = randomToken();
  const now = nowIso();
  await db.prepare('INSERT INTO device_sessions (token_hash, account_id, created_at, last_seen_at) VALUES (?, ?, ?, ?)').bind(await sha256Hex(token), accountId, now, now).run();
  return token;
}

/** Creates an account with a fresh number. Returns the number ONCE. */
export async function createAccount(env: Env, opts: { role: AuthedAccount['role']; label: string | null }): Promise<{ id: string; number: string }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const number = generateAccountNumber();
    const id = newId('acc_');
    const now = nowIso();
    try {
      await env.DB.prepare('INSERT INTO accounts (id, number_hash, number_hint, role, label, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, await numberHash(env, number), '', opts.role, opts.label, now, now)
        .run();
      return { id, number: formatAccountNumber(number) };
    } catch (e) {
      if (!String(e).includes('UNIQUE')) throw e;
    }
  }
  return fail(503, 'temporarily_unavailable', 'Could not allocate a number');
}

/** Replace a lost/exposed number. History is untouched; all devices are signed out. */
export async function replaceNumber(env: Env, accountId: string): Promise<string> {
  const number = generateAccountNumber();
  const now = nowIso();
  const res = await env.DB.batch([
    env.DB.prepare("UPDATE accounts SET number_hash = ?, number_hint = ?, updated_at = ? WHERE id = ? AND status = 'active'").bind(await numberHash(env, number), '', now, accountId),
    env.DB.prepare('UPDATE device_sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now, accountId),
    // A new number means the old phones are out: they stop getting reminders too.
    env.DB.prepare('DELETE FROM push_subscriptions WHERE account_id = ?').bind(accountId),
  ]);
  if (!res[0]?.meta.changes) fail(404, 'not_found', 'Account not found');
  return formatAccountNumber(number);
}

/** A device session ends after this many days without use (sliding; refreshed at most daily). */
export const SESSION_IDLE_DAYS = 180;

/** Cron: forget sessions that were signed out or expired more than 30 days ago. */
export async function pruneSessions(db: D1Database, now = Date.now()): Promise<void> {
  const revokedBefore = new Date(now - 30 * 86_400_000).toISOString();
  const idleBefore = new Date(now - (SESSION_IDLE_DAYS + 30) * 86_400_000).toISOString();
  await db.prepare('DELETE FROM device_sessions WHERE (revoked_at IS NOT NULL AND revoked_at < ?) OR last_seen_at < ?').bind(revokedBefore, idleBefore).run();
}

export const requireAccount: MiddlewareHandler<AppEnv> = async (c, next) => {
  const header = c.req.header('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token.length < 20) return fail(401, 'invalid_auth', 'Please enter your RepRhythm number');
  const row = await c.env.DB.prepare(
    `SELECT a.id, a.preferred_name, a.role, a.onboarded_at, a.status, s.last_seen_at, s.token_hash
       FROM device_sessions s JOIN accounts a ON a.id = s.account_id
      WHERE s.token_hash = ? AND s.revoked_at IS NULL`,
  )
    .bind(await sha256Hex(token))
    .first<{ id: string; preferred_name: string | null; role: AuthedAccount['role']; onboarded_at: string | null; status: string; last_seen_at: string; token_hash: string }>();
  if (!row || row.status !== 'active') return fail(401, 'invalid_auth', 'Please enter your RepRhythm number');
  const idle = Date.now() - Date.parse(row.last_seen_at);
  if (idle > SESSION_IDLE_DAYS * 86_400_000) {
    // A phone unused for half a year signs in again with the number.
    await c.env.DB.prepare('UPDATE device_sessions SET revoked_at = ? WHERE token_hash = ?').bind(nowIso(), row.token_hash).run();
    return fail(401, 'invalid_auth', 'Please enter your RepRhythm number');
  }
  if (idle > 86_400_000) {
    c.executionCtx.waitUntil(c.env.DB.prepare('UPDATE device_sessions SET last_seen_at = ? WHERE token_hash = ?').bind(nowIso(), row.token_hash).run());
  }
  c.set('account', { id: row.id, preferredName: row.preferred_name, role: row.role, onboardedAt: row.onboarded_at });
  await next();
};

export const requireRole = (...roles: AuthedAccount['role'][]): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!roles.includes(c.get('account').role)) fail(403, 'forbidden', 'Not allowed');
  await next();
};

export const authRoutes = new Hono<AppEnv>();

authRoutes.post('/enter', async (c) => {
  const { number } = await parseBody(c, z.object({ number: z.string().max(40) }));
  const digits = normalizeAccountNumber(number);
  if (!digits || !isValidAccountNumber(digits)) {
    // Wrong length is a typing slip, not a guess; don't count it.
    return fail(400, 'invalid_input', 'Enter your 6-digit RepRhythm number.');
  }
  const ipHash = await sha256Hex(`ip:${ipKey(c.req.header('cf-connecting-ip'))}`);
  const ipBucket = `ip:${ipHash.slice(0, 32)}`;
  const tooMany = () => fail(429, 'rate_limited', 'Too many attempts. Please wait an hour and try again.', 3600);
  // Each attempt holds a slot in both buckets while the number is checked (H-1, final audit).
  if (!(await claimGuess(c.env.DB, ipBucket, MAX_FAILURES_PER_IP_HOUR))) return tooMany();
  if (!(await claimGuess(c.env.DB, 'global', MAX_FAILURES_GLOBAL_HOUR))) {
    await releaseGuess(c.env.DB, [ipBucket]);
    // One line the owner can find in the logs when new sign-ins are paused (no IPs, no numbers).
    console.warn(JSON.stringify({ event: 'auth_global_lock' }));
    return tooMany();
  }
  const account = await c.env.DB.prepare("SELECT id, preferred_name, onboarded_at FROM accounts WHERE number_hash = ? AND status = 'active'")
    .bind(await numberHash(c.env, digits))
    .first<{ id: string; preferred_name: string | null; onboarded_at: string | null }>();
  if (!account) return fail(401, 'invalid_auth', 'We couldn’t find that number. Check it with the person who gave it to you.');
  await releaseGuess(c.env.DB, [ipBucket, 'global']);
  const token = await issueSession(c.env.DB, account.id);
  return c.json({ token, accountRef: await accountRef(c.env, account.id), needsName: !account.preferred_name, needsOnboarding: !account.onboarded_at });
});

export const sessionRoutes = new Hono<AppEnv>();


sessionRoutes.get('/', async (c) => {
  const a = c.get('account');
  return c.json({ preferredName: a.preferredName, role: a.role, accountRef: await accountRef(c.env, a.id), needsName: !a.preferredName, needsOnboarding: !a.onboardedAt });
});

sessionRoutes.post('/name', async (c) => {
  const { preferredName } = await parseBody(c, z.object({ preferredName: PreferredName }));
  await c.env.DB.prepare('UPDATE accounts SET preferred_name = ?, updated_at = ? WHERE id = ?').bind(preferredName, nowIso(), c.get('account').id).run();
  return c.json({ preferredName });
});

sessionRoutes.post('/sign-out', async (c) => {
  const token = (c.req.header('authorization') ?? '').slice(7).trim();
  await c.env.DB.prepare('UPDATE device_sessions SET revoked_at = ? WHERE token_hash = ?').bind(nowIso(), await sha256Hex(token)).run();
  return c.json({ ok: true });
});

/** Phones signed in to this account, this one included. */
sessionRoutes.get('/devices', async (c) => {
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM device_sessions WHERE account_id = ? AND revoked_at IS NULL').bind(c.get('account').id).first<{ n: number }>();
  return c.json({ signedIn: n?.n ?? 1 });
});

/** Signs out every other phone (a lost phone, a shared one); this one stays signed in. */
sessionRoutes.post('/sign-out-others', async (c) => {
  const token = (c.req.header('authorization') ?? '').slice(7).trim();
  const res = await c.env.DB.prepare('UPDATE device_sessions SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL AND token_hash != ?')
    .bind(nowIso(), c.get('account').id, await sha256Hex(token)).run();
  return c.json({ ok: true, signedOut: res.meta.changes ?? 0 });
});

/** First admin. Works only while no admin exists and the secret code matches. */
export const bootstrapRoute = new Hono<AppEnv>();
bootstrapRoute.post('/', async (c) => {
  const { code, label } = await parseBody(c, z.object({ code: z.string().min(16).max(128), label: z.string().max(40).optional() }));
  const expected = c.env.BOOTSTRAP_CODE;
  if (!expected || expected.length < 16) return fail(404, 'not_found', 'Not available');
  const admin = await c.env.DB.prepare("SELECT 1 AS x FROM accounts WHERE role = 'admin' LIMIT 1").first();
  if (admin) return fail(404, 'not_found', 'Not available');
  if ((await sha256Hex(code)) !== (await sha256Hex(expected))) {
    await recordFailure(c.env.DB, ['global']);
    return fail(401, 'invalid_auth', 'Code not recognised');
  }
  const created = await createAccount(c.env, { role: 'admin', label: label ?? 'Owner' });
  return c.json({ number: created.number });
});

export const adminAccountRoutes = new Hono<AppEnv>();
adminAccountRoutes.use('*', requireAccount, requireRole('admin'));

adminAccountRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT a.id, a.label, a.preferred_name, a.number_hint, a.role, a.status, a.created_at, a.onboarded_at,
            (SELECT MAX(last_seen_at) FROM device_sessions s WHERE s.account_id = a.id AND s.revoked_at IS NULL) AS last_seen
       FROM accounts a ORDER BY a.created_at`,
  ).all();
  return c.json({ accounts: rows.results });
});

/**
 * Claude spend this month (UTC): calls and tokens by outcome, and per person
 * (label and name only). Read-only; the caps themselves are Worker settings.
 */
adminAccountRoutes.get('/usage', async (c) => {
  const since = monthStart();
  const [byStatus, byAccount] = await c.env.DB.batch([
    c.env.DB.prepare(`SELECT status, COUNT(*) AS requests, COALESCE(SUM(calls), 0) AS calls, COALESCE(SUM(input_tokens), 0) AS input_tokens, COALESCE(SUM(output_tokens), 0) AS output_tokens
       FROM generation_requests WHERE created_at >= ? GROUP BY status ORDER BY status`).bind(since),
    c.env.DB.prepare(`SELECT a.label, a.preferred_name, COALESCE(SUM(g.calls), 0) AS calls
       FROM generation_requests g JOIN accounts a ON a.id = g.account_id WHERE g.created_at >= ? GROUP BY g.account_id ORDER BY calls DESC LIMIT 50`).bind(since),
  ]);
  const rows = byStatus!.results as { status: string; requests: number; calls: number; input_tokens: number; output_tokens: number }[];
  const total = rows.reduce((t, r) => ({ calls: t.calls + r.calls, inputTokens: t.inputTokens + r.input_tokens, outputTokens: t.outputTokens + r.output_tokens }), { calls: 0, inputTokens: 0, outputTokens: 0 });
  return c.json({ since, caps: generationCaps(c.env), total, byStatus: rows, byPerson: byAccount!.results });
});

adminAccountRoutes.post('/', async (c) => {
  const { label, role } = await parseBody(c, z.object({ label: z.string().trim().min(1).max(40), role: z.enum(['user', 'reviewer']).default('user') }));
  const created = await createAccount(c.env, { role, label });
  return c.json(created);
});

adminAccountRoutes.post('/:id/replace-number', async (c) => {
  const number = await replaceNumber(c.env, c.req.param('id'));
  return c.json({ number });
});
