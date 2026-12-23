/// <reference types="node" />
/** D-41 plan rules, checked against the plans they produce. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, type Goal, type Restriction } from '@reprhythm/contracts';
import { catalogView, chooseTemplate, composeFromTemplate, sessionRepeats, weeklyCoverage, MAJOR_MUSCLES, type PlanningContext } from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const A = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => A.has(e.id)).map(asApproved));
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home = (kit: string[]): PlanningContext => ({ setting: 'home', inventory: new Set(kit), restrictions: [], hidden: [] });
const plan = (goal: Goal, days: number, exp: 'beginner' | 'intermediate' | 'experienced', ctx: PlanningContext, mins = 60) =>
  composeFromTemplate({ daysPerWeek: days, experience: exp, primaryGoal: goal, goals: [goal], focusAreas: [], gymCtx: ctx.setting === 'gym' ? ctx : null, homeCtx: ctx.setting === 'home' ? ctx : null, catalog, sessionMinutes: mins });
const patterns = (p: ReturnType<typeof plan>) => p.slots.flatMap((s) => s.items.map((i) => i.pattern));

describe('D-41 plan rules', () => {
  it('fat loss and general fitness skip arm and lateral-raise isolation; strength keeps triceps', () => {
    for (const g of ['fat_loss', 'maintenance'] as const) {
      const ps = patterns(plan(g, 3, 'intermediate', gym));
      for (const iso of ['elbow_flexion', 'elbow_extension', 'shoulder_raise']) expect(ps, `${g} ${iso}`).not.toContain(iso);
    }
    const strength = patterns(plan('strength', 4, 'intermediate', gym));
    expect(strength).toContain('elbow_extension');
    expect(strength).not.toContain('elbow_flexion');
    expect(patterns(plan('muscle_gain', 3, 'intermediate', gym))).toContain('elbow_flexion');
  });

  it('a 4-day strength week is built around the squat, bench and deadlift', () => {
    expect(chooseTemplate(4, 'experienced', 'strength')).toBe('strength_ul_4');
    const anchors = plan('strength', 4, 'experienced', gym, 75).slots.map((s) => s.items.find((i) => i.role === 'anchor')?.gymExerciseId);
    expect(anchors).toEqual(expect.arrayContaining(['barbell_back_squat', 'barbell_bench_press']));
    expect(anchors.some((a) => a === 'barbell_deadlift' || a === 'trap_bar_deadlift')).toBe(true);
  });

  it('four days is upper/lower for beginners too; six days has two leg days', () => {
    expect(chooseTemplate(4, 'beginner')).toBe('upper_lower_4');
    const six = plan('muscle_gain', 6, 'experienced', gym);
    expect(six.slots.filter((s) => ['LOWER_A', 'LOWER_B', 'LEGS'].includes(s.slotCode))).toHaveLength(2);
  });

  it('arm and rear-delt isolation appears at most twice a week; lateral raises keep three sessions (D-48)', () => {
    const six = plan('muscle_gain', 6, 'experienced', gym);
    for (const iso of ['elbow_flexion', 'elbow_extension', 'rear_delt']) expect(patterns(six).filter((p) => p === iso).length, iso).toBeLessThanOrEqual(2);
    // Presses barely train the side delts, so three raise sessions keep them near 9 direct sets a week.
    expect(patterns(six).filter((p) => p === 'shoulder_raise').length).toBe(3);
  });

  it('home with dumbbells and a bench gets loaded presses and rows, not push-ups', () => {
    const p = plan('muscle_gain', 4, 'intermediate', home(['bodyweight', 'floor_mat', 'dumbbell', 'flat_bench', 'adjustable_bench']));
    const ids = p.slots.flatMap((s) => s.items.map((i) => i.homeExerciseId));
    expect(ids).toContain('flat_dumbbell_press');
    expect(ids).not.toContain('push_up');
    expect(ids.some((i) => i === 'one_arm_dumbbell_row' || i === 'incline_dumbbell_row')).toBe(true);
  });

  it('bodyweight only still trains the upper back every week', () => {
    const p = plan('maintenance', 3, 'beginner', home(['bodyweight', 'floor_mat', 'wall', 'chair']), 30);
    const cov = weeklyCoverage(p, catalog, 'home');
    expect(cov.upper_back?.sessions ?? 0).toBeGreaterThanOrEqual(2);
  });
});

describe('D-41 wording and home lower days', () => {
  it('Why does not blame a full gym for isolation the goal left out', async () => {
    const { explainPlan } = await import('../src/index.js');
    const p = plan('fat_loss', 3, 'intermediate', gym);
    const why = explainPlan({ program: p, catalog, goals: ['fat_loss'], primaryGoal: 'fat_loss', experience: 'intermediate', focusAreas: [], daysPerWeek: 3, sessionMinutes: 60, venue: 'gym', gymCtx: gym, homeCtx: null });
    const kit = why.lines.find((l) => l.kind === 'equipment')!.detail;
    expect(kit).not.toMatch(/can’t load/);
    expect(kit).toMatch(/For your goal, .+ get no separate isolation exercise/);
    expect(kit).not.toMatch(/ or /);
  });

  it('a home lower day with dumbbells and a bench uses them', () => {
    const p = plan('muscle_gain', 4, 'intermediate', home(['bodyweight', 'floor_mat', 'dumbbell', 'flat_bench', 'adjustable_bench']));
    const lowerB = p.slots.find((s) => s.slotCode === 'LOWER_B')!;
    expect(lowerB.items[0]!.homeExerciseId).toBe('dumbbell_bench_hip_thrust');
    expect(lowerB.items.some((i) => i.homeExerciseId === 'goblet_squat')).toBe(true);
  });
  it('counts sessions that repeat within a week: five days over three sessions run two of them twice', () => {
    expect(sessionRepeats(3, 5)).toEqual([2, 2, 1]);
    expect(sessionRepeats(4, 4)).toEqual([1, 1, 1, 1]);
    const p = plan('muscle_gain', 3, 'intermediate', gym);
    const once = weeklyCoverage(p, catalog, 'gym');
    const six = weeklyCoverage(p, catalog, 'gym', 6);
    expect(six.chest!.direct).toBe(once.chest!.direct * 2);
    expect(six.chest!.sessions).toBe(once.chest!.sessions * 2);
  });

  it('a beginner on five or six days alternates upper and lower days and stays under the beginner weekly ceiling', () => {
    for (const d of [5, 6]) {
      expect(chooseTemplate(d, 'beginner', 'muscle_gain')).toBe('upper_lower_4');
      const c = weeklyCoverage(plan('muscle_gain', d, 'beginner', gym), catalog, 'gym', d);
      for (const m of MAJOR_MUSCLES.filter((x) => x !== 'glutes')) expect(c[m]?.direct ?? 0, `${m} d${d}`).toBeLessThanOrEqual(16);
      for (const m of ['chest', 'lats', 'quads', 'hamstrings']) expect(c[m]?.sessions ?? 0, `${m} d${d}`).toBeGreaterThanOrEqual(2);
    }
  });
  it('a thin home kit (bodyweight, no floor work) still gives every session a main lift first and at least three lifts', () => {
    const noFloor: Restriction = { id: 'r', code: 'no_floor_work', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
    const ctx: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', 'wall', 'floor_mat']), restrictions: [noFloor], hidden: [] };
    for (const [goal, exp, d] of [['maintenance', 'intermediate', 3], ['muscle_gain', 'beginner', 5]] as const) {
      const p = plan(goal, d, exp, ctx, 45);
      expect(p.slots.length, `${goal} d${d}`).toBeGreaterThanOrEqual(3);
      // Only a wall push-up for the upper body: full-body days, not upper days of leg work.
      expect(p.slots.every((sl) => /full body/i.test(sl.title)), `${goal} d${d} full body`).toBe(true);
      for (const sl of p.slots) {
        const lifts = sl.items.filter((i) => i.role !== 'warmup' && i.role !== 'conditioning' && i.durationSeconds === null);
        expect(['anchor', 'primary'], `${sl.title} opens with a main lift`).toContain(lifts[0]!.role);
        expect(lifts.length, `${sl.title} lifts`).toBeGreaterThanOrEqual(3);
      }
      expect(new Set(p.slots.flatMap((sl) => sl.items.map((i) => i.key))).size).toBe(p.slots.reduce((n, sl) => n + sl.items.length, 0));
    }
  });
});
