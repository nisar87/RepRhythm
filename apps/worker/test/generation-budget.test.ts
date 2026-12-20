import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));

const { harness, onboarded, addAccount } = await import('./helpers/harness.js');
const { loadUserState } = await import('../src/state.js');
const { personaliseProgram, generationBudget, claimGeneration, retireStaleRuns, generationStatus, STALE_RUNNING_MS } = await import('../src/service.js');

beforeEach(() => {
  fake.ctorOptions.length = 0;
  fake.calls.length = 0;
  fake.replies.length = 0;
});

type Row = { id: string; status: string; outcome: string | null; calls: number; created_at: string };
const rows = (h: ReturnType<typeof harness>, accountId: string) => h.db.sqlite.prepare('SELECT id, status, outcome, calls, created_at FROM generation_requests WHERE account_id = ? ORDER BY created_at').all(accountId) as Row[];

async function setup(env: Record<string, string> = {}) {
  const h = harness({ ANTHROPIC_API_KEY: 'test-key', ...env });
  const acc = await onboarded(h);
  // Make sure the template plan exists before generation starts.
  await h.call('GET', '/v1/me/today', { token: acc.token });
  const state = await loadUserState(h.env, acc.id);
  return { h, acc, state };
}

describe('program generation spend', () => {
  it('uses no SDK retries and records one call for a plan that passes first time', async () => {
    const { h, acc, state } = await setup();
    fake.replies.push(JSON.stringify(state.program!.body));
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(fake.ctorOptions).toHaveLength(1);
    expect(fake.ctorOptions[0]!.maxRetries).toBe(0);
    expect(fake.calls).toHaveLength(1);
    const r = rows(h, acc.id);
    expect(r).toHaveLength(1);
    expect(r[0]!.calls).toBe(1);
    expect(out.status).toBe('generated');
    expect(r[0]!.status).toBe('succeeded');
  });

  it('counts a repair turn as its own call', async () => {
    const { h, acc, state } = await setup();
    fake.replies.push('{"schemaVersion":2}', JSON.stringify(state.program!.body));
    await personaliseProgram(h.env, state, { force: false });
    expect(fake.calls).toHaveLength(2);
    expect(rows(h, acc.id)[0]!.calls).toBe(2);
    expect((await generationBudget(h.env, acc.id)).accountUsed).toBe(2);
  });

  it('skips the repair turn when it would exceed the monthly cap', async () => {
    const { h, acc, state } = await setup({ GENERATION_CAP_PER_MONTH: '1' });
    fake.replies.push('{"schemaVersion":2}', JSON.stringify(state.program!.body));
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(fake.calls).toHaveLength(1);
    expect(out.status).toBe('template');
    const r = rows(h, acc.id);
    expect(r[0]).toMatchObject({ status: 'rejected', calls: 1 });
  });

  it('a stale running row becomes uncertain, is kept and still counts against the cap', async () => {
    const { h, acc, state } = await setup({ GENERATION_CAP_PER_MONTH: '1' });
    const old = new Date(Date.now() - STALE_RUNNING_MS - 60_000).toISOString();
    h.db.sqlite.prepare("INSERT INTO generation_requests (id, account_id, kind, input_signature, status, created_at, updated_at) VALUES ('gen_old', ?, 'program', 'sig', 'running', ?, ?)").run(acc.id, old, old);
    const out = await personaliseProgram(h.env, state, { force: true });
    expect(out).toMatchObject({ status: 'template', reason: 'budget_exhausted' });
    expect(fake.calls).toHaveLength(0);
    expect(rows(h, acc.id)).toEqual([expect.objectContaining({ id: 'gen_old', status: 'uncertain', outcome: 'stale_running', calls: 1 })]);
  });

  it('a run that died shows as failed with Try again, never as designing or not started', async () => {
    const { h, acc, state } = await setup();
    const { programSignature } = await import('../src/service.js');
    const sig = await programSignature(state);
    const at = (msAgo: number) => new Date(Date.now() - msAgo).toISOString();
    const plant = (msAgo: number) => {
      h.db.sqlite.prepare('DELETE FROM generation_requests WHERE account_id = ?').run(acc.id);
      h.db.sqlite.prepare("INSERT INTO generation_requests (id, account_id, kind, input_signature, status, calls, created_at, updated_at) VALUES ('gen_dead', ?, 'program', ?, 'running', 1, ?, ?)").run(acc.id, sig, at(msAgo), at(msAgo));
    };
    plant(3 * 60_000);
    expect(await generationStatus(h.env, state)).toMatchObject({ state: 'running', canRetry: false });
    plant(STALE_RUNNING_MS + 60_000);
    const st = await generationStatus(h.env, state);
    expect(st).toMatchObject({ state: 'failed', reason: 'stale_running', canRetry: true });
    expect(st.message).toMatch(/didn’t finish, so your starter plan stays/);
    // Try again retires the dead run and designs a new plan.
    fake.replies.push(JSON.stringify(state.program!.body));
    const out = await personaliseProgram(h.env, state, { force: true });
    expect(out.status).toBe('generated');
    expect(rows(h, acc.id).map((r) => [r.id, r.status])).toEqual([['gen_dead', 'uncertain'], [expect.any(String), 'succeeded']]);
  });

  it('a fresh running row blocks a second generation (no duplicate paid call)', async () => {
    const { h, acc, state } = await setup();
    const now = new Date().toISOString();
    h.db.sqlite.prepare("INSERT INTO generation_requests (id, account_id, kind, input_signature, status, created_at, updated_at) VALUES ('gen_run', ?, 'program', 'sig', 'running', ?, ?)").run(acc.id, now, now);
    const out = await personaliseProgram(h.env, state, { force: true });
    expect(out).toMatchObject({ status: 'template', reason: 'already_running' });
    expect(fake.calls).toHaveLength(0);
    await retireStaleRuns(h.env, acc.id);
    expect(rows(h, acc.id)[0]!.status).toBe('running');
  });

  it('a global monthly cap across all accounts is checked before starting', async () => {
    const { h, acc, state } = await setup({ GENERATION_CAP_GLOBAL: '3' });
    const other = await addAccount(h);
    const now = new Date().toISOString();
    h.db.sqlite.prepare("INSERT INTO generation_requests (id, account_id, kind, input_signature, status, calls, created_at, updated_at) VALUES ('g1', ?, 'program', 's', 'succeeded', 2, ?, ?), ('g2', ?, 'program', 's', 'failed', 1, ?, ?)").run(other.id, now, now, other.id, now, now);
    const out = await personaliseProgram(h.env, state, { force: true });
    expect(out).toMatchObject({ status: 'template', reason: 'budget_exhausted' });
    expect(fake.calls).toHaveLength(0);
    expect(rows(h, acc.id)).toHaveLength(0);
    const status = await generationStatus(h.env, state);
    expect(status.state).toBe('failed');
    expect(status.reason).toBe('budget_exhausted');
  });

  it('the claim itself enforces both caps and one running generation per account', async () => {
    const h = harness({ GENERATION_CAP_PER_MONTH: '2', GENERATION_CAP_GLOBAL: '100' });
    const a = await addAccount(h);
    const first = await claimGeneration(h.env, a.id, 'sig');
    expect(first.status).toBe('claimed');
    expect((await claimGeneration(h.env, a.id, 'sig')).status).toBe('already_running');
    h.db.sqlite.prepare("UPDATE generation_requests SET status = 'succeeded'").run();
    expect((await claimGeneration(h.env, a.id, 'sig')).status).toBe('claimed');
    h.db.sqlite.prepare("UPDATE generation_requests SET status = 'failed'").run();
    expect((await claimGeneration(h.env, a.id, 'sig')).status).toBe('budget_exhausted');
  });

  it('a timeout is recorded as uncertain and counted, never retried', async () => {
    const { h, acc, state } = await setup();
    fake.replies.push(new Error('Request timed out.'));
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(out).toMatchObject({ status: 'template', reason: 'provider_error' });
    expect(fake.calls).toHaveLength(1);
    expect(rows(h, acc.id)[0]).toMatchObject({ status: 'uncertain', calls: 1 });
    // Not paid for again automatically for the same inputs.
    const again = await personaliseProgram(h.env, await loadUserState(h.env, acc.id), { force: false });
    expect(again).toMatchObject({ status: 'template', reason: 'recently_failed' });
    expect(fake.calls).toHaveLength(1);
  });
});
