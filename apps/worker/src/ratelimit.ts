/**
 * Fixed-window counters in D1, sharing the sign-in table `auth_failures`
 * (bucket, window_start, count). Buckets here are prefixed `rl:` so they never
 * mix with the sign-in buckets ('ip:<hash>', 'global').
 *
 * `consume` is one statement, so two requests at once cannot both take the
 * last slot. Bucket names hold account ids only: never numbers, tokens or IPs.
 */
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from './env.js';
import { fail } from './util.js';

export const hourWindow = (now = Date.now()) => Math.floor(now / 3_600_000);
/** A day window expressed in hours, so the hourly cleanup also clears it once the day is over. */
export const dayWindow = (now = Date.now()) => Math.floor(now / 86_400_000) * 24;

/** Takes one slot; false when the window is already full. */
export async function consume(db: D1Database, bucket: string, windowStart: number, limit: number): Promise<boolean> {
  if (limit <= 0) return false;
  const row = await db
    .prepare(
      `INSERT INTO auth_failures (bucket, window_start, count) VALUES (?, ?, 1)
       ON CONFLICT(bucket, window_start) DO UPDATE SET count = count + 1 WHERE auth_failures.count < ?
       RETURNING count`,
    )
    .bind(bucket, windowStart, limit)
    .first<{ count: number }>();
  return !!row;
}

/** Drops windows older than a day (called from the cron). */
export async function pruneCounters(db: D1Database, now = Date.now()): Promise<void> {
  await db.prepare('DELETE FROM auth_failures WHERE window_start < ?').bind(hourWindow(now) - 24).run();
}

/** Per-account hourly budgets. Generous for real use; they stop runaway clients and scripts. */
export const ACCOUNT_LIMITS = { writesPerHour: 600, todayPerHour: 600 } as const;

/**
 * Per-account limit for /v1/me: every write (POST/PUT/PATCH/DELETE) shares one
 * budget and GET /today has its own. Must run after requireAccount.
 */
export const accountRateLimit: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method;
  const write = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
  const isToday = method === 'GET' && /\/v1\/me\/today\/?$/.test(c.req.path);
  if (write || isToday) {
    const acc = c.get('account');
    const [bucket, limit] = write ? [`rl:w:${acc.id}`, ACCOUNT_LIMITS.writesPerHour] : [`rl:t:${acc.id}`, ACCOUNT_LIMITS.todayPerHour];
    if (!(await consume(c.env.DB, bucket, hourWindow(), limit))) {
      const retry = 3600 - Math.floor((Date.now() / 1000) % 3600);
      fail(429, 'rate_limited', 'Too many requests. Please wait a little and try again.', Math.max(1, retry));
    }
  }
  await next();
};
