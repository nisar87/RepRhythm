/// <reference types="node" />
/**
 * Useful approved coverage for the two constrained profiles (catalog audit,
 * step 3): a beginner at home with only mini loop bands, 3 × 45 min, and an
 * experienced 6-day gym week under a high-blood-pressure limit.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type Restriction } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, explainPlan, isEligible, slotSeconds, validateProgram, weeklyCoverage, type PlanningContext } from '../src/index.js';
import { approvedIds } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const APPROVED = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].map((e) => (APPROVED.has(e.id) ? { ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' as const } } : e)));
const ids = (p: { slots: { items: { gymExerciseId: string | null; homeExerciseId: string | null }[] }[] }, venue: 'gym' | 'home') =>
  p.slots.flatMap((s) => s.items.map((i) => (venue === 'gym' ? i.gymExerciseId : i.homeExerciseId)!));

describe('home beginner, mini loop bands only, 3 × 45', () => {
  const ctx: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band']), restrictions: [], hidden: [] };
  const base = { daysPerWeek: 3, experience: 'beginner' as const, primaryGoal: 'muscle_gain' as const, focusAreas: [], gymCtx: null, homeCtx: ctx, catalog, sessionMinutes: 45 };
  const plan = composeFromTemplate({ ...base, goals: ['muscle_gain', 'fat_loss'] });
  const strengthOnly = composeFromTemplate({ ...base, goals: ['muscle_gain'] });
  const cov = weeklyCoverage(plan, catalog, 'home');

  it('validates with approved, eligible exercises only and fits 45 minutes', () => {
    const r = validateProgram(plan, { catalog, gymCtx: null, homeCtx: ctx, sessionMinutes: 45 });
    expect(r.ok ? [] : r.issues).toEqual([]);
    for (const id of ids(plan, 'home')) expect(APPROVED.has(id) && isEligible(catalog.get(id)!, ctx), id).toBe(true);
    for (const s of plan.slots) expect(slotSeconds(s, catalog), s.slotCode).toBeLessThanOrEqual(45 * 60);
  });
  it('trains side delts with the mini band and adds conditioning without displacing strength work', () => {
    expect(cov.side_delts?.direct ?? 0).toBeGreaterThan(0);
    expect(plan.slots.every((s) => s.items.some((i) => i.role === 'conditioning'))).toBe(true);
    const sc = weeklyCoverage(strengthOnly, catalog, 'home');
    for (const m of ['chest', 'upper_back', 'side_delts', 'quads', 'hamstrings', 'glutes', 'abs']) expect(cov[m]?.direct ?? 0, m).toBeGreaterThanOrEqual(sc[m]?.direct ?? 0);
  });
  it('gives lats light work with the mini-band pulldown and names biceps as the kit limit', () => {
    expect(cov.lats?.direct ?? 0).toBeGreaterThan(0);
    expect(cov.biceps?.direct ?? 0).toBe(0);
    const why = explainPlan({ program: plan, catalog, goals: ['muscle_gain', 'fat_loss'], primaryGoal: 'muscle_gain', experience: 'beginner', focusAreas: [], daysPerWeek: 3, sessionMinutes: 45, venue: 'home', gymCtx: null, homeCtx: ctx });
    const kit = why.lines.find((l) => l.kind === 'equipment')!;
    expect(kit.detail).toMatch(/can’t load biceps/);
    expect(kit.detail).toMatch(/A long band or dumbbells would cover them/);
  });
});

describe('experienced gym, 6 days, high blood pressure', () => {
  const hbp: Restriction = { id: 'r', code: 'high_blood_pressure', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
  const kit = ['dumbbell', 'flat_bench', 'adjustable_bench', 'barbell', 'squat_rack', 'cable_station', 'leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'hip_thrust_machine', 'hip_abduction_machine', 'standing_calf_raise_machine', 'lat_pulldown', 'chest_supported_row_machine', 'assisted_pullup_machine', 'pullup_bar', 'bodyweight', 'floor_mat'];
  const ctx: PlanningContext = { setting: 'gym', inventory: new Set(kit), restrictions: [hbp], hidden: [] };
  const plan = composeFromTemplate({ daysPerWeek: 6, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: ctx, homeCtx: null, catalog, sessionMinutes: 60 });

  it('keeps the limit: no exercise with a blocked demand', () => {
    for (const id of ids(plan, 'gym')) expect(catalog.get(id)!.demandTags.filter((t) => ['heavy_bracing', 'breath_hold_risk', 'head_below_heart'].includes(t)), id).toEqual([]);
  });
  it('every lower-body day has a main lift, not only the hip thrust machine', () => {
    const lower = plan.slots.filter((s) => ['LOWER_A', 'LOWER_B', 'LEGS'].includes(s.slotCode));
    expect(lower).toHaveLength(3);
    const mains = lower.map((s) => s.items.find((i) => i.role === 'anchor')?.gymExerciseId);
    expect(mains.every(Boolean)).toBe(true);
    expect(new Set(mains).size).toBe(3);
    expect(mains).toContain('machine_hip_thrust');
  });
  it('Why names the limit, what it leaves out and the main lifts used instead', () => {
    const why = explainPlan({ program: plan, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: 'experienced', focusAreas: [], daysPerWeek: 6, sessionMinutes: 60, venue: 'gym', gymCtx: ctx, homeCtx: null });
    const line = why.lines.find((l) => l.kind === 'restriction')!;
    expect(line.detail).toMatch(/Leaves out .*Squat/);
    expect(line.detail).toMatch(/Main lifts: .*Goblet Squat.* instead/);
    expect(line.detail).toMatch(/2 reps short of failure/);
  });
});
