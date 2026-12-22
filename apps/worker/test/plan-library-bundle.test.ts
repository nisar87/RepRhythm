/// <reference types="node" />
/** D-42: the bundled library serves a matching person a reviewed plan with no Claude call. */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));

const { harness, seedCatalog, addAccount, PROFILE } = await import('./helpers/harness.js');
const { loadUserState } = await import('../src/state.js');
const { personaliseProgram } = await import('../src/service.js');
const { LIBRARY } = await import('../src/library.generated.js');

const BUNDLE = JSON.parse(readFileSync(new URL('../../../content/plan-library/library.json', import.meta.url), 'utf8')) as unknown;

describe('bundled plan library', () => {
  it('holds reviewed plans for gym and home', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(100);
    expect(new Set(LIBRARY.map((e) => e.setting))).toEqual(new Set(['gym', 'home']));
    expect(BUNDLE).toBeTruthy();
  });

  it('a beginner, 2 days of 30 minutes in a full gym, muscle gain, gets the library plan without Claude', async () => {
    const entry = LIBRARY.find((e) => e.signature === 'muscle_gain|muscle_gain|beginner|d2|m30|none|balanced|any_impact' && e.setting === 'gym')!;
    expect(entry).toBeTruthy();
    const h = harness({ ANTHROPIC_API_KEY: 'test-key' });
    seedCatalog(h);
    const acc = await addAccount(h);
    const body = structuredClone(PROFILE);
    Object.assign(body.profile, { goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: 'beginner', yearsTrained: 0, weekdays: [1, 4], sessionMinutes: 30, focusAreas: [], startingPoint: 'muscular' });
    (body as { equipment: unknown[] }).equipment = [{ setting: 'gym', items: [...entry.kit], bandLevels: { mini: ['light', 'medium', 'heavy'], long: ['light', 'medium', 'heavy'] } }];
    const put = await h.call('PUT', '/v1/me/profile', { body, token: acc.token });
    expect(put.status).toBe(200);
    await h.call('GET', '/v1/me/today', { token: acc.token });
    const state = await loadUserState(h.env, acc.id);
    const out = await personaliseProgram(h.env, state, { force: false });
    expect(out.status).toBe('library');
    expect(out.program.source).toBe('library');
    expect(fake.calls).toHaveLength(0);
    expect(out.program.body.slots.length).toBe((entry.body as { slots: unknown[] }).slots.length);
  });
});
