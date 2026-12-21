/**
 * Fat-loss cardio dose (D-35): a changed dose rebuilds the plan, an unchanged one keeps every
 * existing plan as it is, and Claude gets minutes and impact only, never the body-shape choice.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FakeClaude } from './helpers/fake-claude.js';

const fake = vi.hoisted(() => ({ ctorOptions: [], calls: [], replies: [] }) as FakeClaude);
vi.mock('@anthropic-ai/sdk', async () => (await import('./helpers/fake-claude.js')).fakeAnthropicModule(fake));

const { harness, onboarded } = await import('./helpers/harness.js');
const { loadUserState } = await import('../src/state.js');
const { personaliseProgram, programSignature } = await import('../src/service.js');

beforeEach(() => {
  fake.ctorOptions.length = 0;
  fake.calls.length = 0;
  fake.replies.length = 0;
});

describe('fat-loss cardio dose', () => {
  it('changes the plan signature only when the dose goes above the earlier default', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const state = await loadUserState(h.env, acc.id);
    const sig = (goals: string[], startingPoint: string | null) => programSignature({ ...state, profile: { ...state.profile!, goals: goals as never, startingPoint: startingPoint as never } });
    // Without fat loss the shape never matters.
    expect(await sig(['muscle_gain'], 'extra_weight')).toBe(await sig(['muscle_gain'], 'muscular'));
    // Lean, unsure or unanswered keep the earlier 10 minutes and the same signature.
    const base = await sig(['muscle_gain', 'fat_loss'], null);
    expect(await sig(['muscle_gain', 'fat_loss'], 'muscular')).toBe(base);
    expect(await sig(['muscle_gain', 'fat_loss'], 'unsure')).toBe(base);
    // More to lose means a different dose and a new plan.
    expect(await sig(['muscle_gain', 'fat_loss'], 'muscle_some_fat')).not.toBe(base);
    expect(await sig(['muscle_gain', 'fat_loss'], 'average')).toBe(await sig(['muscle_gain', 'fat_loss'], 'muscle_some_fat'));
    expect(await sig(['muscle_gain', 'fat_loss'], 'extra_weight')).not.toBe(await sig(['muscle_gain', 'fat_loss'], 'muscle_some_fat'));
  });

  it('saving a fuller starting point rebuilds the starter plan with longer, low-impact cardio and no Claude call', async () => {
    const h = harness();
    const acc = await onboarded(h);
    const call = (m: string, p: string, body?: unknown) => h.call(m, p, { token: acc.token, body });
    const prof = (await call('GET', '/v1/me/profile')).json;
    const cardio = async () => {
      const program = (await call('GET', '/v1/me/program')).json.program;
      return program.body.slots.flatMap((s: { items: { role: string; durationSeconds: number | null; gymExerciseId: string | null }[] }) => s.items.filter((i) => i.role === 'conditioning'));
    };
    const put = async (startingPoint: string, rev: number) => call('PUT', '/v1/me/profile', {
      expectedRevision: rev,
      profile: { ...prof.profile, goals: ['muscle_gain', 'fat_loss'], primaryGoal: 'muscle_gain', startingPoint, sessionMinutes: 90 },
      equipment: Object.values(prof.equipment).filter(Boolean).map((e: any) => ({ setting: e.setting, items: e.items, bandLevels: e.bandLevels })),
      restrictions: [],
    });
    expect((await put('muscular', prof.revision)).status).toBe(200);
    await call('GET', '/v1/me/today');
    expect((await cardio()).every((i: { durationSeconds: number }) => i.durationSeconds === 600)).toBe(true);
    const rev = (await call('GET', '/v1/me/profile')).json.revision;
    expect((await put('extra_weight', rev)).status).toBe(200);
    await call('GET', '/v1/me/today');
    const after = await cardio();
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((i: { durationSeconds: number }) => i.durationSeconds >= 600 && i.durationSeconds <= 1500)).toBe(true);
    expect(after.some((i: { durationSeconds: number }) => i.durationSeconds === 1500)).toBe(true);
    expect(after.every((i: { gymExerciseId: string }) => ['treadmill_incline_walk', 'stationary_bike_steady', 'elliptical_steady', 'low_impact_cardio_circuit'].includes(i.gymExerciseId))).toBe(true);
    const why = (await call('GET', '/v1/me/plan/why')).json;
    expect(JSON.stringify(why)).toMatch(/low-impact cardio/);
    await Promise.all(h.waits);
    expect(fake.calls).toHaveLength(0);
  });

  it('Claude gets one shared cardio dose, so the body-shape choice cannot be inferred', async () => {
    const h = harness({ ANTHROPIC_API_KEY: 'test-key' });
    const acc = await onboarded(h);
    await h.call('GET', '/v1/me/today', { token: acc.token });
    const state = await loadUserState(h.env, acc.id);
    const withShape = { ...state, profile: { ...state.profile!, goals: ['muscle_gain', 'fat_loss'] as never, startingPoint: 'extra_weight' as never } };
    fake.replies.push(JSON.stringify(state.program!.body));
    await personaliseProgram(h.env, withShape, { force: true });
    expect(fake.calls).toHaveLength(1);
    const sent = JSON.stringify(fake.calls[0]);
    // The same dose for every fat-loss starting point (extra weight gets 25 minutes in its own plan).
    expect(sent).toContain('\\"cardio\\":{\\"minutesPerSession\\":20,\\"minMinutesPerSession\\":10,\\"lowImpactOnly\\":true}');
    const lean = { ...withShape, profile: { ...withShape.profile, startingPoint: 'lean' as never } };
    fake.replies.push(JSON.stringify(state.program!.body));
    await personaliseProgram(h.env, lean, { force: true });
    const sentLean = JSON.stringify(fake.calls[1]);
    expect(sentLean.match(/cardio\\":\{[^}]*\}/)?.[0]).toBe(sent.match(/cardio\\":\{[^}]*\}/)?.[0]);
    expect(sent).not.toContain('extra_weight');
    expect(sent).not.toContain('startingPoint');
  });
});

describe('Claude plans get the real cardio dose locally', () => {
  it('raises or lowers conditioning to the person’s dose and leaves other items alone', async () => {
    const { fitCardioDose } = await import('../src/service.js');
    const body = { slots: [{ items: [{ role: 'conditioning', durationSeconds: 1200 }, { role: 'primary', durationSeconds: null }, { role: 'accessory', durationSeconds: 45 }] }] };
    expect(fitCardioDose(body, 25).slots[0]!.items.map((i) => i.durationSeconds)).toEqual([1500, null, 45]);
    expect(fitCardioDose(body, 10).slots[0]!.items.map((i) => i.durationSeconds)).toEqual([600, null, 45]);
    expect(fitCardioDose(body, 20)).toBe(body);
    expect(fitCardioDose(body, undefined)).toBe(body);
  });
});
