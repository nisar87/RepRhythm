/// <reference types="node" />
/**
 * D-42: a reviewed library plan for the person's choices is used without calling Claude,
 * but only when they have the scenario's kit and the plan passes the same gate for them.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
const lib = vi.hoisted(() => ({ entries: [] as { signature: string; setting: 'gym' | 'home'; kit: string[]; body: unknown }[] }));
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));
vi.mock('../src/library.generated.js', () => ({ LIBRARY_RELEASE: 'test', get LIBRARY() { return lib.entries; } }));

const { harness, onboarded } = await import('./helpers/harness.js');
const { loadUserState, planningContext } = await import('../src/state.js');
const { personaliseProgram } = await import('../src/service.js');
const { librarySignature } = await import('../src/library.js');

beforeEach(() => {
  fake.ctorOptions.length = 0;
  fake.calls.length = 0;
  fake.replies.length = 0;
  lib.entries.length = 0;
});

async function setup() {
  const h = harness({ ANTHROPIC_API_KEY: 'test-key' });
  const acc = await onboarded(h);
  await h.call('GET', '/v1/me/today', { token: acc.token });
  const state = await loadUserState(h.env, acc.id);
  const p = state.profile!;
  const setting = p.defaultSetting;
  const ctx = planningContext(state, setting)!;
  const signature = librarySignature({ goal: p.primaryGoal, goals: p.goals, experience: p.experience, days: p.weekdays.length, minutes: p.sessionMinutes, limits: state.restrictions.filter((r) => r.status === 'active').map((r) => r.code), focus: p.focusAreas, startingPoint: p.startingPoint });
  return { h, acc, state, setting, kit: [...ctx.inventory].sort(), signature };
}

describe('plan library', () => {
  it('uses a matching library plan without calling Claude', async () => {
    const { h, acc, state, setting, kit, signature } = await setup();
    // Library plans are written for one place; the home exercises are filled in for this person.
    const body = structuredClone(state.program!.body);
    for (const sl of body.slots) for (const it of sl.items) it.homeExerciseId = null;
    body.summary = 'Library plan';
    lib.entries.push({ signature, setting, kit, body });
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(out.status).toBe('library');
    expect(out.program.source).toBe('library');
    expect(out.program.body.summary).toBe('Library plan');
    expect(fake.calls).toHaveLength(0);
    // Home alternatives are filled in about as well as the rule plan does with this kit (mini bands only).
    const homeShare = (b: typeof body) => { const l = b.slots.flatMap((sl) => sl.items).filter((i) => i.role !== 'warmup' && i.role !== 'conditioning'); return l.filter((i) => i.homeExerciseId).length / l.length; };
    expect(homeShare(out.program.body)).toBeGreaterThanOrEqual(homeShare(state.program!.body) - 0.1);
    const status = await h.call('GET', '/v1/me/programs/status', { token: acc.token });
    expect(status.json.state).toBe('personal');
  });

  it('skips an entry whose kit the person does not have', async () => {
    const { h, state, setting, kit, signature } = await setup();
    lib.entries.push({ signature, setting, kit: [...kit, 'rowing_machine_not_owned'], body: state.program!.body });
    fake.replies.push(JSON.stringify(state.program!.body));
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(out.status).toBe('generated');
    expect(fake.calls).toHaveLength(1);
  });

  it('skips an entry that fails the gate for this person', async () => {
    const { h, state, setting, kit, signature } = await setup();
    const bad = structuredClone(state.program!.body);
    const item = bad.slots[0]!.items.find((i) => i.role !== 'warmup')!;
    if (setting === 'gym') item.gymExerciseId = 'made_up_exercise';
    else item.homeExerciseId = 'made_up_exercise';
    lib.entries.push({ signature, setting, kit, body: bad });
    fake.replies.push(JSON.stringify(state.program!.body));
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(out.status).toBe('generated');
    expect(fake.calls).toHaveLength(1);
  });

  it('does not match other choices', async () => {
    const { h, state, setting, kit, signature } = await setup();
    lib.entries.push({ signature: signature.replace(/\|d\d+\|/, '|d9|'), setting, kit, body: state.program!.body });
    fake.replies.push(JSON.stringify(state.program!.body));
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(out.status).toBe('generated');
  });
});
