/** Settings → AI assistants: turn the connector on or off, see connected apps, and undo their changes (D-45). */
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env.js';
import { nowIso, parseBody, fail } from '../util.js';
import { ToolRefusal, undoChange } from '../mcp/tools.js';

export const aiRoutes = new Hono<AppEnv>();

aiRoutes.get('/ai', async (c) => {
  const id = c.get('account').id;
  const [acc, grants, changes] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT ai_enabled FROM accounts WHERE id = ?').bind(id),
    c.env.DB.prepare('SELECT id, client_name, created_at, last_used_at FROM oauth_grants WHERE account_id = ? AND revoked_at IS NULL ORDER BY created_at DESC').bind(id),
    c.env.DB.prepare('SELECT id, client_name, summary, created_at, undone_at FROM ai_changes WHERE account_id = ? ORDER BY created_at DESC LIMIT 20').bind(id),
  ]);
  const enabled = ((acc!.results[0] as { ai_enabled?: number } | undefined)?.ai_enabled ?? 0) === 1;
  return c.json({
    enabled,
    connectorUrl: `${new URL(c.req.url).origin}/mcp`,
    connections: (grants!.results as { id: string; client_name: string; created_at: string; last_used_at: string | null }[]).map((g) => ({ id: g.id, name: g.client_name, connectedAt: g.created_at, lastUsedAt: g.last_used_at })),
    changes: (changes!.results as { id: string; client_name: string; summary: string; created_at: string; undone_at: string | null }[]).map((x) => ({ id: x.id, by: x.client_name, summary: x.summary, at: x.created_at, undone: !!x.undone_at })),
  });
});

/** Turning it off disconnects every app at once. */
aiRoutes.put('/ai', async (c) => {
  const { enabled } = await parseBody(c, z.object({ enabled: z.boolean() }));
  const id = c.get('account').id;
  const now = nowIso();
  const stmts = [c.env.DB.prepare('UPDATE accounts SET ai_enabled = ?, updated_at = ? WHERE id = ?').bind(enabled ? 1 : 0, now, id)];
  if (!enabled) {
    stmts.push(c.env.DB.prepare('UPDATE oauth_grants SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now, id));
    stmts.push(c.env.DB.prepare('UPDATE oauth_tokens SET revoked_at = ? WHERE account_id = ? AND revoked_at IS NULL').bind(now, id));
  }
  await c.env.DB.batch(stmts);
  return c.json({ enabled });
});

aiRoutes.delete('/ai/connections/:id', async (c) => {
  const id = c.get('account').id;
  const grant = c.req.param('id');
  const now = nowIso();
  const [g] = await c.env.DB.batch([
    c.env.DB.prepare('UPDATE oauth_grants SET revoked_at = ? WHERE id = ? AND account_id = ? AND revoked_at IS NULL').bind(now, grant, id),
    c.env.DB.prepare('UPDATE oauth_tokens SET revoked_at = ? WHERE grant_id = ? AND account_id = ? AND revoked_at IS NULL').bind(now, grant, id),
  ]);
  if (!g?.meta.changes) fail(404, 'not_found', 'Not connected');
  return c.json({ ok: true });
});

aiRoutes.post('/ai/changes/:id/undo', async (c) => {
  try {
    const summary = await undoChange(c.env, c.executionCtx as ExecutionContext, c.get('account'), c.req.param('id'));
    return c.json({ ok: true, undone: summary });
  } catch (e) {
    if (e instanceof ToolRefusal) fail(409, 'invalid_input', e.message);
    throw e;
  }
});
