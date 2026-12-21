import { describe, expect, it, vi } from 'vitest';
import { addAccount, harness } from './helpers/harness.js';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));

const prog = { task: 'progression', loadType: 'machine_kg', situation: 'top_of_range', experience: 'intermediate', role: 'main' };

describe('build-time decisions endpoint (D-36)', () => {
  it('is not served outside staging, even to an admin', async () => {
    const h = harness({ ENVIRONMENT: 'pilot', ANTHROPIC_API_KEY: 'k' });
    const admin = await addAccount(h, { role: 'admin' });
    expect((await h.call('POST', '/v1/admin/decisions/ask', { token: admin.token, body: prog })).status).toBe(404);
    expect(fake.calls).toHaveLength(0);
  });

  it('refuses anyone but an admin', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'k' });
    const user = await addAccount(h, { name: 'Sam' });
    expect((await h.call('POST', '/v1/admin/decisions/ask', { token: user.token, body: prog })).status).toBe(403);
    expect(fake.calls).toHaveLength(0);
  });

  it('asks Claude with catalog data and guidance only, and returns the structured answer', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'k' });
    const admin = await addAccount(h, { role: 'admin', name: 'Alex' });
    fake.replies.push(JSON.stringify({ action: 'increase_load', amount: null, note: 'Add the smallest step next time.', evidence: ['G-PROG'] }));
    const r = await h.call('POST', '/v1/admin/decisions/ask', { token: admin.token, body: prog });
    expect(r.status).toBe(200);
    expect(r.json.output.action).toBe('increase_load');
    expect(r.json.promptVersion).toBe('decisions-v4');
    const sent = JSON.stringify(fake.calls.at(-1));
    expect(sent).not.toContain('Alex');
    const fmt = (fake.calls.at(-1) as { output_config: { format: { schema: { properties: { action: { enum: string[] } } } } } }).output_config.format.schema;
    expect(fmt.properties.action.enum).toEqual(['increase_load', 'hold', 'reduce_load']);
  });

  it('limits a swap ranking to the candidates sent', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'k' });
    const admin = await addAccount(h, { role: 'admin' });
    fake.replies.push(JSON.stringify({ choices: [] }));
    const body = { task: 'swap_rank', setting: 'gym', codes: [], from: { id: 'a', name: 'A' }, candidates: [{ id: 'b' }, { id: 'c' }] };
    expect((await h.call('POST', '/v1/admin/decisions/ask', { token: admin.token, body })).status).toBe(200);
    const s = JSON.stringify(fake.calls.at(-1));
    expect(s).toContain('"enum":["b","c"]');
  });
});

describe('limit batch', () => {
  it('adapts several reviewed lists in one call at the requested effort', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'k' });
    const admin = await addAccount(h, { role: 'admin' });
    fake.replies.push(JSON.stringify({ lists: [], issues: [] }));
    const body = { task: 'swap_limit_batch', effort: 'medium', setting: 'home', code: 'high_blood_pressure', items: [{ from: { id: 'a' }, choices: [{ id: 'b' }, { id: 'c' }] }, { from: { id: 'd' }, choices: [{ id: 'c' }] }] };
    expect((await h.call('POST', '/v1/admin/decisions/ask', { token: admin.token, body })).status).toBe(200);
    const sent = fake.calls.at(-1) as { output_config: { effort: string } };
    expect(sent.output_config.effort).toBe('medium');
    expect(JSON.stringify(sent)).toContain('"enum":["a","d"]');
  });
});

describe('batch (half price)', () => {
  it('submits many decisions, reports progress, then returns parsed answers with cached-token counts', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'k' });
    const admin = await addAccount(h, { role: 'admin' });
    const bad = await h.call('POST', '/v1/admin/decisions/batch', { token: admin.token, body: { requests: [{ id: 'x', body: { task: 'nope' } }] } });
    expect(bad.status).toBe(400);
    const sub = await h.call('POST', '/v1/admin/decisions/batch', { token: admin.token, body: { requests: [{ id: 'p1', body: prog }, { id: 'p2', effort: 'medium', body: { ...prog, caution: 'strain' } }] } });
    expect(sub.status).toBe(200);
    const sent = fake.batches!.at(-1)!;
    expect(sent.requests.map((r) => r.custom_id)).toEqual(['p1', 'p2']);
    const sys = sent.requests[0]!.params.system as { text: string; cache_control?: unknown }[];
    expect(sys[1]!.cache_control).toEqual({ type: 'ephemeral' });
    expect(sys[1]!.text).toContain('G-PROG');
    expect((sent.requests[1]!.params.output_config as { effort: string }).effort).toBe('medium');
    expect('fallbacks' in sent.requests[0]!.params).toBe(false);
    const id = sub.json.batchId as string;
    expect((await h.call('GET', `/v1/admin/decisions/batch/${id}`, { token: admin.token })).json.status).toBe('in_progress');
    sent.ended = true;
    fake.replies.push(JSON.stringify({ action: 'hold', amount: null, note: 'Hold.', evidence: ['G-RIR'] }), 'not json');
    const done = (await h.call('GET', `/v1/admin/decisions/batch/${id}`, { token: admin.token })).json;
    expect(done.results[0]).toMatchObject({ id: 'p1', output: { action: 'hold' }, cacheReadTokens: 5 });
    expect(done.results[1]).toMatchObject({ id: 'p2', error: 'claude_bad_json' });
  });

  it('is not served outside staging', async () => {
    const h = harness({ ENVIRONMENT: 'pilot', ANTHROPIC_API_KEY: 'k' });
    const admin = await addAccount(h, { role: 'admin' });
    expect((await h.call('POST', '/v1/admin/decisions/batch', { token: admin.token, body: { requests: [{ id: 'p1', body: prog }] } })).status).toBe(404);
  });
});
