/// <reference types="node" />
/** Fat-loss cardio dose follows the starting point; lifting is never reduced for it (D-35). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type ProgramBody } from '@reprhythm/contracts';
import { cardioDose, catalogView, composeFromTemplate, explainPlan, impactfulCardio, isLowImpact, restDayWalks, slotSeconds, validateProgram, type PlanningContext, type StartingPointChoice } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET, 'long_loop_band']), restrictions: [], hidden: [] };

const plan = (startingPoint: StartingPointChoice, mins: number, goals: ('muscle_gain' | 'fat_loss')[] = ['muscle_gain', 'fat_loss'], ctx: 'gym' | 'home' = 'gym') =>
  composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: goals[0]!, goals, focusAreas: [], gymCtx: ctx === 'gym' ? gym : null, homeCtx: ctx === 'home' ? home : null, catalog, sessionMinutes: mins, startingPoint });
const cardioMins = (p: ProgramBody) => p.slots.map((s) => s.items.filter((i) => i.role === 'conditioning').reduce((n, i) => n + (i.durationSeconds ?? 0) / 60, 0));
const liftingSets = (p: ProgramBody) => p.slots.reduce((n, s) => n + s.items.filter((i) => i.role !== 'conditioning' && i.role !== 'warmup').reduce((m, i) => m + i.sets, 0), 0);
const LOW_IMPACT = new Set(['treadmill_incline_walk', 'stationary_bike_steady', 'elliptical_steady', 'low_impact_cardio_circuit']);

describe('cardio dose', () => {
  it('rises with how much there is to lose, and only with a fat-loss goal', () => {
    expect(cardioDose(['muscle_gain'], 'extra_weight')).toBeNull();
    expect(cardioDose(['fat_loss'], 'muscular')?.minutesPerSession).toBe(10);
    expect(cardioDose(['fat_loss'], null)?.minutesPerSession).toBe(10);
    expect(cardioDose(['fat_loss'], 'unsure')?.minutesPerSession).toBe(10);
    expect(cardioDose(['fat_loss'], 'muscle_some_fat')).toMatchObject({ minutesPerSession: 20, lowImpactOnly: false });
    expect(cardioDose(['fat_loss'], 'average')?.minutesPerSession).toBe(20);
    expect(cardioDose(['fat_loss'], 'extra_weight')).toMatchObject({ minutesPerSession: 25, lowImpactOnly: true, weeklyTargetMinutes: 200 });
    // Every fat-loss plan aims at least at the WHO minimum of 150 minutes a week.
    for (const sp of ['muscular', null, 'unsure', 'average', 'extra_weight'] as const) expect(cardioDose(['fat_loss'], sp)!.weeklyTargetMinutes).toBeGreaterThanOrEqual(150);
  });

  it('suggests rest-day walks only to close a real gap', () => {
    const high = cardioDose(['fat_loss'], 'extra_weight');
    expect(restDayWalks(high, 140, 4)).toEqual({ count: 2, minutes: 30 });
    expect(restDayWalks(high, 100, 4)).toEqual({ count: 3, minutes: 35 }); // three rest days, so a little longer each
    expect(restDayWalks(high, 190, 4)).toBeNull();
    expect(restDayWalks(high, 0, 7)).toBeNull(); // no rest days to walk on
    expect(restDayWalks(cardioDose(['fat_loss'], 'muscular'), 40, 4)).toEqual({ count: 3, minutes: 40 });
    expect(restDayWalks(cardioDose(['fat_loss'], 'muscular'), 0, 6)).toEqual({ count: 1, minutes: 60 }); // capped at an hour
    expect(restDayWalks(cardioDose(['fat_loss'], 'muscular'), 140, 4)).toBeNull();
  });

  it('puts the dose in the plan, low-impact for extra weight', () => {
    expect(cardioMins(plan('muscular', 90))).toEqual([10, 10, 10, 10]);
    expect(cardioMins(plan('muscle_some_fat', 90))).toEqual([20, 20, 20, 20]);
    expect(cardioMins(plan('extra_weight', 90))).toEqual([25, 25, 25, 25]);
    expect(cardioMins(plan('extra_weight', 90, ['muscle_gain']))).toEqual([0, 0, 0, 0]);
    for (const ctx of ['gym', 'home'] as const) {
      const p = plan('extra_weight', 90, ['muscle_gain', 'fat_loss'], ctx);
      for (const it of p.slots.flatMap((s) => s.items).filter((i) => i.role === 'conditioning')) {
        expect(LOW_IMPACT.has((ctx === 'gym' ? it.gymExerciseId : it.homeExerciseId)!), `${ctx} ${it.gymExerciseId ?? it.homeExerciseId}`).toBe(true);
      }
    }
  });

  it('never takes lifting away for cardio, and still fits the session time', () => {
    for (const mins of [45, 60, 75, 90]) {
      const lean = plan('muscular', mins);
      for (const sp of ['muscle_some_fat', 'extra_weight'] as const) {
        const p = plan(sp, mins);
        expect(liftingSets(p), `${sp} ${mins} min`).toBe(liftingSets(lean));
        for (const s of p.slots) expect(slotSeconds(s, catalog), `${sp} ${mins} min ${s.slotCode}`).toBeLessThanOrEqual(mins * 60);
        for (const m of cardioMins(p)) expect(m === 0 || m >= 10).toBe(true);
        const checked = validateProgram(p, { catalog, gymCtx: gym, homeCtx: null, sessionMinutes: mins });
        expect(checked.ok, `${sp} ${mins}: ${JSON.stringify(checked.ok ? [] : checked.issues)}`).toBe(true);
      }
    }
  });

  it('Why states the cardio from the saved plan and the walks that close the gap', () => {
    const why = (sp: StartingPointChoice, mins: number) => {
      const p = plan(sp, mins);
      return explainPlan({ program: p, catalog, goals: ['muscle_gain', 'fat_loss'], primaryGoal: 'muscle_gain', experience: 'experienced', focusAreas: [], daysPerWeek: 4, sessionMinutes: mins, venue: 'gym', gymCtx: gym, homeCtx: null, startingPoint: sp })
        .lines.find((l) => l.kind === 'goal')!.detail;
    };
    expect(why('muscular', 90)).toMatch(/Each session ends with 10 min of steady cardio\. Add a brisk 40-min walk on 3 rest days to reach about 150 min a week\.$/);
    expect(why('muscle_some_fat', 45)).toMatch(/session time is full with lifting, so cardio moves to rest days\. Add a brisk 60-min walk on 3 rest days to reach about 180 min a week\./);
    expect(why('muscle_some_fat', 90)).toMatch(/Each session ends with 20 min of steady cardio\. Add a brisk 35-min walk on 3 rest days to reach about 180 min a week\.$/);
    expect(why('extra_weight', 90)).toMatch(/Each session ends with 25 min of steady, low-impact cardio\. Add a brisk 35-min walk on 3 rest days to reach about 200 min a week\./);
  });

  it('never picks a high-impact cardio exercise when the dose must be low-impact', () => {
    const base = [...load('gym'), ...load('home-bands')];
    const stepJack = base.find((e) => e.id === 'step_jack')!;
    const burpee = { ...stepJack, id: 'test_burpee', familyId: 'test_burpee', name: 'Test burpee', demandTags: ['jumping', 'high_impact'] as typeof stepJack.demandTags, demandTagsReviewed: true, substitutions: [] };
    const withBurpee = catalogView([...base, burpee]);
    expect(isLowImpact(stepJack)).toBe(true);
    expect(isLowImpact(burpee)).toBe(false);
    // Home with only the jumping option left for cardio.
    const otherCardio = base.filter((e) => e.roles.includes('conditioning') || e.patterns.includes('conditioning')).map((e) => e.id);
    const onlyJumps: PlanningContext = { ...home, hidden: otherCardio.map((exerciseId) => ({ exerciseId, reason: 'dislike' as const, createdAt: '2026-01-01T00:00:00Z' })) };
    const make = (sp: StartingPointChoice) => composeFromTemplate({ daysPerWeek: 3, experience: 'beginner', primaryGoal: 'fat_loss', goals: ['fat_loss'], focusAreas: [], gymCtx: null, homeCtx: onlyJumps, catalog: withBurpee, sessionMinutes: 90, startingPoint: sp });
    const ids = (p: ProgramBody) => p.slots.flatMap((s) => s.items).filter((i) => i.role === 'conditioning').map((i) => i.homeExerciseId);
    expect(ids(make('muscular'))).toContain('test_burpee'); // no limit: allowed
    expect(ids(make('extra_weight'))).not.toContain('test_burpee');
    expect(impactfulCardio(make('muscular'), withBurpee)).toEqual(['test_burpee']);
    expect(impactfulCardio(make('extra_weight'), withBurpee)).toEqual([]);
  });
});
