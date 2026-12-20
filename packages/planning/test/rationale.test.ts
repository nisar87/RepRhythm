/// <reference types="node" />
/**
 * "Why this plan?" must agree with the saved plan: Claude explains, the plan
 * supplies every number. Regression: Claude wrote that biceps were trained in
 * 3 sessions while the activated plan trained them on 4 days.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type Restriction, type Target } from '@reprhythm/contracts';
import { catalogView, cleanRationale, composeFromTemplate, rationaleView, stripNumericClaims, weeklyCoverage, type PlanningContext } from '../src/index.js';
import { approvedIds } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const APPROVED = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => APPROVED.has(e.id)).map((e) => ({ ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' as const } })));
const hbp: Restriction = { id: 'r', code: 'high_blood_pressure', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
const kit = ['dumbbell', 'flat_bench', 'adjustable_bench', 'barbell', 'squat_rack', 'cable_station', 'leg_press', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'hip_thrust_machine', 'hip_abduction_machine', 'standing_calf_raise_machine', 'lat_pulldown', 'chest_supported_row_machine', 'pullup_bar', 'bodyweight', 'floor_mat', 'lateral_raise_machine', 'pec_deck'];
const ctx: PlanningContext = { setting: 'gym', inventory: new Set(kit), restrictions: [hbp], hidden: [] };
const FOCUS: Target[] = ['chest', 'side_delts', 'biceps'];
const input = { daysPerWeek: 6, experience: 'experienced' as const, primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], gymCtx: ctx, homeCtx: null, catalog, sessionMinutes: 60 };
const plan = composeFromTemplate({ ...input, focusAreas: FOCUS });
const starter = composeFromTemplate({ ...input, focusAreas: [] });

describe('number claims in Claude text are removed', () => {
  it('drops sentences with digits, counted number words or twice', () => {
    expect(stripNumericClaims('Biceps are trained in 3 sessions. Curls come after rows so they stay fresh.')).toBe('Curls come after rows so they stay fresh.');
    expect(stripNumericClaims('Arms get trained three times a week. Pressing comes first.')).toBe('Pressing comes first.');
    expect(stripNumericClaims('Chest is hit twice weekly.')).toBe('');
    expect(stripNumericClaims('Keeps 8–12 reps on presses.')).toBe('');
    expect(stripNumericClaims('An added pulling exercise helps your back.')).toBe('An added pulling exercise helps your back.');
  });
  it('keeps only known targets and exercises that are in the plan', () => {
    const inPlan = plan.slots[0]!.items[0]!.gymExerciseId!;
    const [r] = cleanRationale([{ change: 'More curls', why: 'x', evidence: ['G-FREQ'], targets: ['biceps', 'nonsense' as Target], exerciseIds: [inPlan, 'barbell_back_squat'] }], plan);
    expect(r!.targets).toEqual(['biceps']);
    expect(r!.exerciseIds).toEqual([inPlan]);
  });
});

describe('facts come from the saved plan', () => {
  const cov = weeklyCoverage(plan, catalog, 'gym');
  const base = weeklyCoverage(starter, catalog, 'gym');
  // Claude's count is off by one from the plan, as in the reported case (said 3, plan had 4).
  const said = cov.biceps!.sessions - 1;
  const claude = [
    { change: `Biceps trained in ${said} sessions`, why: `Biceps are trained in ${said} sessions. Spreading curls keeps each session short.`, evidence: ['G-FREQ'], targets: ['biceps' as Target], exerciseIds: ['cable_curl', 'dumbbell_curl'] },
    { change: 'More side-delt work', why: 'Lateral raises recover fast, so they can be repeated.', evidence: ['G-FREQ', 'G-DOSE'] },
  ];
  const view = rationaleView(claude, plan, starter, catalog, 'gym');

  it('the wrong session count never reaches the screen; the real one does', () => {
    const text = view.map((v) => `${v.change} ${v.why}`).join(' ');
    expect(text).not.toMatch(/\d/);
    // The headline was a count claim: the remaining reason sentence leads instead.
    expect(view[0]!.change).toBe('Spreading curls keeps each session short');
    expect(view[0]!.facts).toEqual([{ key: 'biceps', label: 'Biceps', sets: cov.biceps!.direct, sessions: cov.biceps!.sessions, starterSets: base.biceps!.direct, starterSessions: base.biceps!.sessions }]);
  });
  it('a headline that was only a count claim leads with the first reason instead', () => {
    const [v] = rationaleView([{ change: 'Lower day count drops to 2', why: 'Your priorities are all upper body, so a lower day becomes an upper day. Squats stay the main quad work.', evidence: [], targets: ['quads' as Target] }], plan, starter, catalog, 'gym');
    expect(v!.change).toBe('Your priorities are all upper body, so a lower day becomes an upper day');
    expect(v!.why).toBe('Squats stay the main quad work.');
    expect(v!.facts[0]!.sets).toBe(cov.quads!.direct);
  });
  it('with no text left, the headline says which way the plan moved', () => {
    const [v] = rationaleView([{ change: 'Biceps on 4 days', why: 'Biceps get 12 sets.', evidence: [], targets: ['biceps' as Target] }], plan, starter, catalog, 'gym');
    const f = v!.facts[0]!;
    expect(v!.change).toBe(f.sets > f.starterSets ? 'More Biceps work' : f.sets < f.starterSets ? 'Less Biceps work' : 'Biceps reshaped');
    expect(v!.why).toBe('');
  });
  it('infers the muscle from the text when Claude gave no targets', () => {
    expect(view[1]!.facts.map((f) => f.key)).toEqual(['side_delts']);
    expect(view[1]!.facts[0]!.sets).toBe(cov.side_delts!.direct);
  });
  it('pictures are the plan’s own exercises with their illustrations', () => {
    const planIds = new Set(plan.slots.flatMap((s) => s.items.map((i) => i.gymExerciseId)));
    for (const x of view[0]!.exercises) {
      expect(planIds.has(x.id)).toBe(true);
      expect(x.pose).not.toBeNull();
      expect(x.mainTargets).toContain('biceps');
    }
  });
});
