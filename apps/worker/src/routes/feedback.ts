import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env.js';
import { requireAccount, requireRole } from '../auth.js';
import { fail, newId, nowIso, parseBody } from '../util.js';

const FeedbackBody = z.object({
  kind: z.enum(['problem', 'idea', 'exercise', 'other']),
  message: z.string().trim().min(3).max(1000),
  /** Which tab it was sent from; no other context is attached. */
  screen: z.enum(['today', 'workout', 'history', 'nutrition', 'settings']).nullable().default(null),
  contactOk: z.boolean().default(false),
});

export const feedbackRoutes = new Hono<AppEnv>();

feedbackRoutes.post('/feedback', async (c) => {
  const body = await parseBody(c, FeedbackBody);
  const acc = c.get('account');
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE account_id = ? AND created_at >= ?').bind(acc.id, since).first<{ n: number }>();
  if ((n?.n ?? 0) >= 10) fail(429, 'rate_limited', 'Thanks! That’s plenty for today. Try again tomorrow.');
  await c.env.DB.prepare('INSERT INTO feedback (id, account_id, kind, message, screen, contact_ok, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(newId('fb_'), acc.id, body.kind, body.message, body.screen, body.contactOk ? 1 : 0, nowIso()).run();
  return c.json({ ok: true });
});

export const adminFeedbackRoutes = new Hono<AppEnv>();
adminFeedbackRoutes.use('*', requireAccount, requireRole('admin'));

adminFeedbackRoutes.get('/', async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT f.id, f.kind, f.message, f.screen, f.status, f.created_at,
            CASE WHEN f.contact_ok = 1 THEN COALESCE(a.preferred_name, a.label) END AS sender
     FROM feedback f JOIN accounts a ON a.id = f.account_id ORDER BY f.created_at DESC LIMIT 100`,
  ).all();
  return c.json({ items: rows.results });
});

adminFeedbackRoutes.post('/:id/done', async (c) => {
  await c.env.DB.prepare("UPDATE feedback SET status = 'done' WHERE id = ?").bind(c.req.param('id')).run();
  return c.json({ ok: true });
});
