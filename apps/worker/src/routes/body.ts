import { Hono } from 'hono';
import { z } from 'zod';
import { localDateInZone } from '@reprhythm/planning';
import type { AppEnv } from '../env.js';
import { fail, nowIso, parseBody } from '../util.js';

/**
 * Optional body measurements (PRG-01): weight and waist by local day. Stored in
 * metric; the app converts for display. They do not change nutrition targets
 * or the plan (those use the inputs in Nutrition), and they never leave D1
 * except in the person's own export.
 */
export const bodyRoutes = new Hono<AppEnv>();

// A real calendar day: 2026-02-30 is refused (final audit 8).
const DateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => { const t = Date.parse(`${d}T00:00:00Z`); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d; });
const BodyLog = z
  .object({
    weightKg: z.number().min(25).max(350).nullable(),
    waistCm: z.number().min(40).max(250).nullable(),
  })
  .refine((b) => b.weightKg !== null || b.waistCm !== null, 'Enter a weight or a waist size');

async function today(c: { env: AppEnv['Bindings']; get: (k: 'account') => { id: string } }) {
  const row = await c.env.DB.prepare('SELECT data FROM profiles WHERE account_id = ?').bind(c.get('account').id).first<{ data: string }>();
  const tz = row ? ((JSON.parse(row.data) as { timeZone?: string }).timeZone ?? 'UTC') : 'UTC';
  return localDateInZone(new Date(), tz);
}

bodyRoutes.get('/body-logs', async (c) => {
  const rows = await c.env.DB.prepare('SELECT local_date, weight_kg, waist_cm FROM body_logs WHERE account_id = ? ORDER BY local_date DESC LIMIT 120')
    .bind(c.get('account').id)
    .all<{ local_date: string; weight_kg: number | null; waist_cm: number | null }>();
  return c.json({ today: await today(c), items: rows.results.map((r) => ({ localDate: r.local_date, weightKg: r.weight_kg, waistCm: r.waist_cm })) });
});

bodyRoutes.put('/body-logs/:date', async (c) => {
  const date = DateParam.safeParse(c.req.param('date'));
  if (!date.success) fail(400, 'invalid_input', 'Unknown date');
  if (date.data! > (await today(c))) fail(400, 'invalid_input', 'That date hasn’t happened yet');
  const b = await parseBody(c, BodyLog);
  // Two decimals so a value typed in lb or in reads back exactly after conversion.
  const round = (v: number | null) => (v === null ? null : Math.round(v * 100) / 100);
  await c.env.DB.prepare(
    `INSERT INTO body_logs (account_id, local_date, weight_kg, waist_cm, updated_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (account_id, local_date) DO UPDATE SET weight_kg = excluded.weight_kg, waist_cm = excluded.waist_cm, updated_at = excluded.updated_at`,
  )
    .bind(c.get('account').id, date.data, round(b.weightKg), round(b.waistCm), nowIso())
    .run();
  return c.json({ ok: true });
});

bodyRoutes.delete('/body-logs/:date', async (c) => {
  const date = DateParam.safeParse(c.req.param('date'));
  if (!date.success) fail(400, 'invalid_input', 'Unknown date');
  await c.env.DB.prepare('DELETE FROM body_logs WHERE account_id = ? AND local_date = ?').bind(c.get('account').id, date.data).run();
  return c.json({ ok: true });
});
