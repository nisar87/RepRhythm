/**
 * Catalog review (reviewer/admin) and staging-only dev tooling.
 * Approval is per exact version: if a record changed since it was shown,
 * the decision is refused.
 */
import { Hono } from 'hono';
import { z } from 'zod';
import Anthropic from '@anthropic-ai/sdk';
import { Exercise, prescribabilityProblems } from '@reprhythm/contracts';
import { requireAccount, requireRole } from '../auth.js';
import type { AppEnv, Env } from '../env.js';
import { bumpCatalogRevision } from '../catalog.js';
import { fail, newId, nowIso, parseBody, sha256Hex } from '../util.js';
import { consume, dayWindow } from '../ratelimit.js';

export const reviewRoutes = new Hono<AppEnv>();
reviewRoutes.use('*', requireAccount, requireRole('reviewer', 'admin'));

interface Row {
  id: string;
  version: number;
  status: string;
  source: string;
  data: string;
  flagged: number;
  priority: number;
}

/** Reasons a record must be reviewed on its own, not in a bulk batch. */
function individualReasons(e: Exercise, flagged: boolean): string[] {
  const r: string[] = [];
  if (flagged) r.push('second check raised issues');
  const ac = e.review.autoCheck;
  if (!ac) r.push('not yet checked');
  else if (ac.confidence < 0.85) r.push(`check confidence ${Math.round(ac.confidence * 100)}%`);
  if (!e.demandTagsReviewed && e.demandTags.length === 0) r.push('no exertion tags set');
  if (e.demandTags.some((t) => ['heavy_bracing', 'breath_hold_risk', 'spinal_axial_loading', 'overhead_loading'].includes(t))) r.push('high-demand movement');
  return r;
}

function present(row: Row) {
  const e = JSON.parse(row.data) as Exercise;
  const reasons = individualReasons(e, row.flagged === 1);
  return {
    exercise: e,
    status: row.status,
    flagged: row.flagged === 1,
    priority: row.priority,
    needsIndividualReview: reasons.length > 0,
    individualReasons: reasons,
    usableAfterApproval: prescribabilityProblems({ ...e, review: { ...e.review, status: 'approved' } }),
  };
}

reviewRoutes.get('/summary', async (c) => {
  const rows = await c.env.DB.prepare('SELECT status, COUNT(*) AS n, SUM(flagged) AS flagged FROM catalog_exercises GROUP BY status').all<{ status: string; n: number; flagged: number }>();
  return c.json({ byStatus: rows.results });
});

const QueueQuery = z.object({
  status: z.enum(['pending', 'imported', 'draft', 'checked', 'approved', 'rejected', 'retired']).default('pending'),
  setting: z.enum(['gym', 'home']).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});

reviewRoutes.get('/queue', async (c) => {
  const q = QueueQuery.safeParse(c.req.query());
  if (!q.success) fail(400, 'invalid_input', `query: ${q.error!.issues[0]?.path.join('.') ?? ''} ${q.error!.issues[0]?.message ?? 'invalid'}`);
  const { status, setting, limit, offset } = q.data!;
  const statuses = status === 'pending' ? ['draft', 'checked'] : [status];
  const rows = await c.env.DB.prepare(
    `SELECT id, version, status, source, data, flagged, priority FROM catalog_exercises
      WHERE status IN (${statuses.map(() => '?').join(',')})
        AND (? IS NULL OR EXISTS (SELECT 1 FROM json_each(json_extract(data, '$.settings')) WHERE value = ?))
      ORDER BY flagged DESC, priority ASC, id ASC LIMIT ? OFFSET ?`,
  ).bind(...statuses, setting ?? null, setting ?? null, limit, offset).all<Row>();
  return c.json({ items: rows.results.map(present), nextOffset: rows.results.length === limit ? offset + limit : null });
});

reviewRoutes.get('/exercises/:id', async (c) => {
  const row = await c.env.DB.prepare('SELECT id, version, status, source, data, flagged, priority FROM catalog_exercises WHERE id = ?').bind(c.req.param('id')).first<Row>();
  if (!row) fail(404, 'not_found', 'Exercise not found');
  const history = await c.env.DB.prepare('SELECT decision, version, notes, created_at FROM catalog_reviews WHERE exercise_id = ? ORDER BY created_at DESC LIMIT 20').bind(row!.id).all();
  return c.json({ ...present(row!), history: history.results });
});

const Decision = z.object({
  decision: z.enum(['approve', 'reject', 'retire']),
  version: z.number().int().min(1),
  notes: z.string().max(500).nullable().default(null),
});

const STATUS_FOR = { approve: 'approved', reject: 'rejected', retire: 'retired' } as const;

function decide(e: Exercise, decision: keyof typeof STATUS_FOR, reviewer: string, notes: string | null): Exercise {
  return {
    ...e,
    demandTagsReviewed: decision === 'approve' ? true : e.demandTagsReviewed,
    review: { ...e.review, status: STATUS_FOR[decision], reviewer, reviewedAt: nowIso(), ...(notes ? { notes } : {}) },
  };
}

async function applyDecision(env: Env, reviewerId: string, id: string, version: number, decision: keyof typeof STATUS_FOR, notes: string | null): Promise<D1PreparedStatement[]> {
  const row = await env.DB.prepare('SELECT data, version FROM catalog_exercises WHERE id = ?').bind(id).first<{ data: string; version: number }>();
  if (!row) fail(404, 'not_found', `Exercise ${id} not found`);
  if (row!.version !== version) fail(409, 'revision_conflict', `${id} changed since you opened it`);
  const reviewerTag = (await sha256Hex(reviewerId)).slice(0, 12);
  const next = decide(JSON.parse(row!.data) as Exercise, decision, reviewerTag, notes);
  return [
    env.DB.prepare('UPDATE catalog_exercises SET status = ?, data = ?, updated_at = ? WHERE id = ? AND version = ?').bind(next.review.status, JSON.stringify(next), nowIso(), id, version),
    env.DB.prepare('INSERT INTO catalog_reviews (id, exercise_id, version, reviewer_account_id, decision, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(newId('rev_'), id, version, reviewerId, decision, notes, nowIso()),
  ];
}

reviewRoutes.post('/exercises/:id/decision', async (c) => {
  const body = await parseBody(c, Decision);
  const stmts = await applyDecision(c.env, c.get('account').id, c.req.param('id'), body.version, body.decision, body.notes);
  await c.env.DB.batch([...stmts, await bumpCatalogRevision(c.env.DB)]);
  return c.json({ ok: true });
});

/** Edits create a new version and return the record to "draft" for approval. */
reviewRoutes.put('/exercises/:id', async (c) => {
  const { exercise, version } = await parseBody(c, z.object({ exercise: Exercise, version: z.number().int().min(1) }), { detail: true });
  const id = c.req.param('id');
  if (exercise.id !== id) fail(400, 'invalid_input', 'Id cannot change');
  const next: Exercise = { ...exercise, version: version + 1, provenance: { ...exercise.provenance }, review: { ...exercise.review, status: 'draft', autoCheck: undefined } };
  const res = await c.env.DB.batch([
    c.env.DB.prepare("UPDATE catalog_exercises SET version = ?, status = 'draft', data = ?, flagged = 0, updated_at = ? WHERE id = ? AND version = ?").bind(next.version, JSON.stringify(next), nowIso(), id, version),
    c.env.DB.prepare("INSERT INTO catalog_reviews (id, exercise_id, version, reviewer_account_id, decision, notes, created_at) VALUES (?, ?, ?, ?, 'edit', NULL, ?)").bind(newId('rev_'), id, next.version, c.get('account').id, nowIso()),
    await bumpCatalogRevision(c.env.DB),
  ]);
  if (!res[0]!.meta.changes) fail(409, 'revision_conflict', 'Changed since you opened it');
  return c.json({ ok: true, version: next.version });
});

/**
 * Bulk approve: the client sends exactly the ids+versions it displayed.
 * Anything needing individual review is refused, never silently included.
 */
reviewRoutes.post('/bulk-approve', async (c) => {
  const { items } = await parseBody(c, z.object({ items: z.array(z.object({ id: z.string().max(80), version: z.number().int().min(1) })).min(1).max(50) }));
  const rows = await c.env.DB.prepare(`SELECT id, version, status, source, data, flagged, priority FROM catalog_exercises WHERE id IN (${items.map(() => '?').join(',')})`).bind(...items.map((i) => i.id)).all<Row>();
  const byId = new Map(rows.results.map((r) => [r.id, r]));
  const approved: string[] = [];
  const refused: { id: string; reason: string }[] = [];
  const stmts: D1PreparedStatement[] = [];
  for (const it of items) {
    const row = byId.get(it.id);
    if (!row) { refused.push({ id: it.id, reason: 'not found' }); continue; }
    if (row.version !== it.version) { refused.push({ id: it.id, reason: 'changed since shown' }); continue; }
    const p = present(row);
    if (p.needsIndividualReview) { refused.push({ id: it.id, reason: p.individualReasons.join('; ') }); continue; }
    stmts.push(...(await applyDecision(c.env, c.get('account').id, it.id, it.version, 'approve', 'bulk')));
    approved.push(it.id);
  }
  if (stmts.length) await c.env.DB.batch([...stmts, await bumpCatalogRevision(c.env.DB)]);
  return c.json({ approved, refused });
});

// ---------------------------------------------------------------------------
// Staging-only tooling, protected by DEV_TOOLS_KEY (never enabled in pilot).

// ─── Runtime coverage gaps (spec §5) ───────────────────────────────────────
const GAP_STATES = ['open', 'queued', 'draft_created', 'reviewed', 'resolved', 'rejected', 'snoozed'] as const;
const GapState = z.enum(GAP_STATES);
interface GapRow { gap_key: string; data: string; count: number; state: string; first_seen: string; last_seen: string; catalog_revision: number; note: string | null }
const presentGap = (r: GapRow) => ({ key: r.gap_key, scenario: JSON.parse(r.data) as unknown, count: r.count, state: r.state, firstSeen: r.first_seen, lastSeen: r.last_seen, catalogRevision: r.catalog_revision, note: r.note });

async function listGaps(env: Env, states: string[]) {
  const rows = await env.DB.prepare(`SELECT gap_key, data, count, state, first_seen, last_seen, catalog_revision, note FROM catalog_gaps WHERE state IN (${states.map(() => '?').join(',')}) ORDER BY count DESC, last_seen DESC LIMIT 200`)
    .bind(...states)
    .all<GapRow>();
  return rows.results.map(presentGap);
}

async function setGapState(env: Env, key: string, state: z.infer<typeof GapState>, note: string | null) {
  const rev = await env.DB.prepare("SELECT value FROM catalog_meta WHERE key = 'revision'").first<{ value: string }>();
  const res = await env.DB.prepare('UPDATE catalog_gaps SET state = ?, note = COALESCE(?, note), state_revision = ?, state_changed_at = ? WHERE gap_key = ?')
    .bind(state, note, Number(rev?.value ?? 0), nowIso(), key)
    .run();
  if (!res.meta.changes) fail(404, 'not_found', 'Unknown gap');
}

reviewRoutes.get('/gaps', async (c) => {
  const q = c.req.query('state');
  const states = q ? q.split(',').filter((s): s is (typeof GAP_STATES)[number] => (GAP_STATES as readonly string[]).includes(s)) : ['open', 'queued', 'draft_created', 'reviewed'];
  const counts = await c.env.DB.prepare('SELECT state, COUNT(*) AS n FROM catalog_gaps GROUP BY state').all<{ state: string; n: number }>();
  return c.json({ counts: Object.fromEntries(counts.results.map((r) => [r.state, r.n])), items: await listGaps(c.env, states.length ? states : ['open']) });
});

const GapStateBody = z.object({ key: z.string().min(3).max(300), state: GapState, note: z.string().trim().max(200).nullable().default(null) });
reviewRoutes.post('/gaps/state', async (c) => {
  const b = await parseBody(c, GapStateBody);
  await setGapState(c.env, b.key, b.state, b.note);
  return c.json({ ok: true });
});

export const devRoutes = new Hono<AppEnv>();

devRoutes.use('*', async (c, next) => {
  const key = c.env.DEV_TOOLS_KEY;
  if ((c.env.ENVIRONMENT !== 'staging' && c.env.ENVIRONMENT !== 'test') || !key || key.length < 32) fail(404, 'not_found', 'Not found');
  const given = c.req.header('x-dev-key') ?? '';
  const [a, b] = await Promise.all([sha256Hex(given), sha256Hex(key!)]);
  if (a !== b) fail(401, 'invalid_auth', 'Bad key');
  await next();
});

/** Loose shape check for the proxy: a Messages request with a bounded output. */
const DevClaudeBody = z
  .object({
    model: z.string().max(80).optional(),
    max_tokens: z.number().int().min(1).max(64_000),
    messages: z.array(z.unknown()).min(1).max(50),
  })
  .passthrough();

export const DEV_CLAUDE_DAILY_CAP_DEFAULT = 30;

/**
 * Thin proxy so catalog tooling can use the Worker's Claude key. Staging only,
 * and every call (paid or not) takes one slot of a small daily budget in D1.
 * No automatic retries: a timed-out paid call is never replayed.
 */
devRoutes.post('/claude', async (c) => {
  if (c.env.ENVIRONMENT !== 'staging') fail(404, 'not_found', 'Not found');
  if (!c.env.ANTHROPIC_API_KEY) fail(503, 'temporarily_unavailable', 'ANTHROPIC_API_KEY is not set on the Worker');
  if (Number(c.req.header('content-length') ?? '0') > 1_000_000) fail(413, 'invalid_input', 'Request too large');
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    fail(400, 'invalid_input', 'Body must be JSON');
  }
  const parsed = DevClaudeBody.safeParse(raw);
  if (!parsed.success) fail(400, 'invalid_input', `body: ${parsed.error!.issues[0]?.path.join('.') ?? ''} ${parsed.error!.issues[0]?.message ?? 'invalid'}`);
  const body = parsed.data as Record<string, unknown>;
  const model = (body.model as string | undefined) || c.env.CLAUDE_MODEL;
  if (!model) fail(400, 'invalid_input', 'body.model is required when CLAUDE_MODEL is not set');
  const capRaw = Number(c.env.DEV_CLAUDE_DAILY_CAP ?? DEV_CLAUDE_DAILY_CAP_DEFAULT);
  const cap = Number.isFinite(capRaw) && capRaw >= 0 ? Math.floor(capRaw) : DEV_CLAUDE_DAILY_CAP_DEFAULT;
  if (!(await consume(c.env.DB, 'rl:dev_claude', dayWindow(), cap))) fail(429, 'quota_exhausted', 'Daily limit for the dev Claude proxy reached', 3600);
  const client = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 280_000 });
  const params = { ...body, model, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as unknown as Parameters<typeof client.beta.messages.stream>[0];
  const message = await client.beta.messages.stream(params).finalMessage();
  return c.json(message);
});

const UpsertBody = z.object({
  items: z.array(z.object({ exercise: Exercise, flagged: z.boolean().default(false), priority: z.number().int().min(0).max(1000).default(100) })).min(1).max(100),
  /** Overwrite records a human already approved/rejected. Off by default. */
  overwriteReviewed: z.boolean().default(false),
});

/**
 * Tooling can only ever add work for a human: an upserted record is stored as
 * "checked" when the tool says it passed its automatic check, otherwise as
 * "draft". Approval (and rejection/retirement) happens only in the review routes.
 */
export function upsertStatus(sent: Exercise['review']['status']): 'draft' | 'checked' {
  return sent === 'checked' ? 'checked' : 'draft';
}

devRoutes.post('/catalog/upsert', async (c) => {
  const { items, overwriteReviewed } = await parseBody(c, UpsertBody, { detail: true });
  const now = nowIso();
  const guard = overwriteReviewed ? '' : " WHERE catalog_exercises.status NOT IN ('approved','rejected','retired')";
  const stmts = items.map(({ exercise, flagged, priority }) => {
    const status = upsertStatus(exercise.review.status);
    // No reviewer or review date can arrive through tooling either.
    const e: Exercise = { ...exercise, review: { ...exercise.review, status, reviewer: undefined, reviewedAt: undefined } };
    return c.env.DB.prepare(
      `INSERT INTO catalog_exercises (id, version, status, source, data, flagged, priority, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET version = excluded.version, status = excluded.status, source = excluded.source, data = excluded.data,
         flagged = excluded.flagged, priority = excluded.priority, updated_at = excluded.updated_at${guard}`,
    ).bind(e.id, e.version, status, e.provenance.source, JSON.stringify(e), flagged ? 1 : 0, priority, now);
  });
  const res = await c.env.DB.batch([...stmts, await bumpCatalogRevision(c.env.DB)]);
  return c.json({ written: res.slice(0, -1).filter((r) => r.meta.changes).length, received: items.length });
});

devRoutes.get('/catalog/export', async (c) => {
  const rows = await c.env.DB.prepare('SELECT data, status, flagged, priority FROM catalog_exercises ORDER BY id').all<{ data: string; status: string; flagged: number; priority: number }>();
  return c.json({ items: rows.results.map((r) => ({ exercise: JSON.parse(r.data), flagged: r.flagged === 1, priority: r.priority })) });
});

/** Queued gaps for the offline draft batch (tools/catalog draft-gaps --runtime). */
devRoutes.get('/gaps', async (c) => c.json({ items: await listGaps(c.env, (c.req.query('state') ?? 'queued').split(',')) }));
devRoutes.post('/gaps/state', async (c) => {
  const b = await parseBody(c, GapStateBody);
  await setGapState(c.env, b.key, b.state, b.note);
  return c.json({ ok: true });
});
