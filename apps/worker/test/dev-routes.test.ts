import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));

const { harness, starterExercises } = await import('./helpers/harness.js');
const { upsertStatus } = await import('../src/routes/review.js');

const KEY = 'k'.repeat(40);
const dev = { 'x-dev-key': KEY };

beforeEach(() => {
  fake.ctorOptions.length = 0;
  fake.calls.length = 0;
  fake.replies.length = 0;
});

describe('dev catalog upsert never approves', () => {
  it('maps statuses: checked stays checked, everything else becomes draft', () => {
    expect(upsertStatus('approved')).toBe('draft');
    expect(upsertStatus('rejected')).toBe('draft');
    expect(upsertStatus('retired')).toBe('draft');
    expect(upsertStatus('imported')).toBe('draft');
    expect(upsertStatus('draft')).toBe('draft');
    expect(upsertStatus('checked')).toBe('checked');
  });

  it('stores an "approved" record as draft, in the column and in the JSON, without reviewer fields', async () => {
    const h = harness({ DEV_TOOLS_KEY: KEY });
    const [a, b] = starterExercises();
    const approved = { ...a!, review: { ...a!.review, status: 'approved', reviewer: 'someone', reviewedAt: '2026-01-01T00:00:00Z' } };
    const checked = { ...b!, review: { ...b!.review, status: 'checked' } };
    const res = await h.call('POST', '/v1/dev/catalog/upsert', { headers: dev, body: { items: [{ exercise: approved }, { exercise: checked }] } });
    expect(res.status).toBe(200);
    expect(res.json.written).toBe(2);
    const rows = h.db.sqlite.prepare('SELECT id, status, data FROM catalog_exercises ORDER BY id').all() as { id: string; status: string; data: string }[];
    const byId = new Map(rows.map((r) => [r.id, r]));
    const ra = byId.get(a!.id)!;
    expect(ra.status).toBe('draft');
    const data = JSON.parse(ra.data);
    expect(data.review.status).toBe('draft');
    expect(data.review.reviewer).toBeUndefined();
    expect(data.review.reviewedAt).toBeUndefined();
    expect(byId.get(b!.id)!.status).toBe('checked');
  });

  it('does not touch a human-approved record unless overwriteReviewed, and then demotes it to draft', async () => {
    const h = harness({ DEV_TOOLS_KEY: KEY });
    const [a] = starterExercises();
    h.db.sqlite.prepare("INSERT INTO catalog_exercises (id, version, status, source, data, flagged, priority, updated_at) VALUES (?, 1, 'approved', 'x', '{}', 0, 100, 'now')").run(a!.id);
    const body = { items: [{ exercise: { ...a!, review: { ...a!.review, status: 'approved' } } }] };
    expect((await h.call('POST', '/v1/dev/catalog/upsert', { headers: dev, body })).json.written).toBe(0);
    expect((h.db.sqlite.prepare('SELECT status FROM catalog_exercises WHERE id = ?').get(a!.id) as { status: string }).status).toBe('approved');
    expect((await h.call('POST', '/v1/dev/catalog/upsert', { headers: dev, body: { ...body, overwriteReviewed: true } })).json.written).toBe(1);
    expect((h.db.sqlite.prepare('SELECT status FROM catalog_exercises WHERE id = ?').get(a!.id) as { status: string }).status).toBe('draft');
  });
});

describe('dev Claude proxy', () => {
  const msg = { model: 'm', max_tokens: 100, messages: [{ role: 'user', content: 'hi' }] };

  it('is not available outside staging, even with the dev key', async () => {
    const h = harness({ DEV_TOOLS_KEY: KEY, ANTHROPIC_API_KEY: 'test-key' });
    const res = await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg });
    expect(res.status).toBe(404);
    expect(fake.calls).toHaveLength(0);
  });

  it('needs the dev key', async () => {
    const h = harness({ ENVIRONMENT: 'staging', DEV_TOOLS_KEY: KEY, ANTHROPIC_API_KEY: 'test-key' });
    expect((await h.call('POST', '/v1/dev/claude', { headers: { 'x-dev-key': 'nope' }, body: msg })).status).toBe(401);
  });

  it('counts every call against a daily cap stored in D1, with no SDK retries', async () => {
    const h = harness({ ENVIRONMENT: 'staging', DEV_TOOLS_KEY: KEY, ANTHROPIC_API_KEY: 'test-key', DEV_CLAUDE_DAILY_CAP: '2' });
    fake.replies.push('{"a":1}', '{"a":2}', '{"a":3}');
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg })).status).toBe(200);
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg })).status).toBe(200);
    const third = await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg });
    expect(third.status).toBe(429);
    expect(third.json.error.code).toBe('quota_exhausted');
    expect(fake.calls).toHaveLength(2);
    expect(fake.ctorOptions.every((o) => o.maxRetries === 0)).toBe(true);
    const row = h.db.sqlite.prepare("SELECT count FROM auth_failures WHERE bucket = 'rl:dev_claude'").get() as { count: number };
    expect(row.count).toBe(2);
  });

  it('a failed (possibly billed) call still uses its slot', async () => {
    const h = harness({ ENVIRONMENT: 'staging', DEV_TOOLS_KEY: KEY, ANTHROPIC_API_KEY: 'test-key', DEV_CLAUDE_DAILY_CAP: '1' });
    fake.replies.push(new Error('Request timed out'), '{}');
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg })).status).toBe(500);
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg })).status).toBe(429);
    expect(fake.calls).toHaveLength(1);
  });

  it('rejects malformed requests before spending a slot', async () => {
    const h = harness({ ENVIRONMENT: 'staging', DEV_TOOLS_KEY: KEY, ANTHROPIC_API_KEY: 'test-key', DEV_CLAUDE_DAILY_CAP: '1' });
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: { messages: [] } })).status).toBe(400);
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: { ...msg, max_tokens: 10_000_000 } })).status).toBe(400);
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: { max_tokens: 10, messages: [{}] } })).status).toBe(400); // no model anywhere
    fake.replies.push('{}');
    expect((await h.call('POST', '/v1/dev/claude', { headers: dev, body: msg })).status).toBe(200);
  });
});
