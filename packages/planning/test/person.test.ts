import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Exercise, FULL_GYM_PRESET } from '@reprhythm/contracts';
import { bodyMassIndex, catalogView, composeFromTemplate, explainPlan, personNote, type PlanningContext } from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const B = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => B.has(e.id)).map(asApproved));
const gym: PlanningContext = { setting: 'gym', inventory: new Set([...FULL_GYM_PRESET, 'bodyweight', 'floor_mat']), restrictions: [], hidden: [] };
const plan = (ageYears: number | undefined, bmi: number | null, goal: 'maintenance' | 'strength' | 'muscle_gain' = 'maintenance') =>
  composeFromTemplate({ daysPerWeek: 3, experience: 'intermediate', primaryGoal: goal, goals: [goal], focusAreas: [], gymCtx: gym, homeCtx: null, catalog, sessionMinutes: 60, ageYears, bmi });
const lifts = (p: ReturnType<typeof plan>) => p.slots.flatMap((s) => s.items).filter((i) => i.role !== 'warmup' && i.role !== 'conditioning');

describe('age and body size (D-43)', () => {
  it('BMI from height and weight', () => {
    expect(bodyMassIndex(170, 72.25)).toBe(25);
    expect(bodyMassIndex(null, 80)).toBeNull();
  });
  it('from 60: about 2 sets an exercise, 10–15 reps, at least 2 in reserve', () => {
    for (const i of lifts(plan(66, 26))) {
      expect(i.sets).toBeLessThanOrEqual(2);
      if (i.repsMin !== null) expect(i.repsMin).toBeGreaterThanOrEqual(10);
      if (i.rirTarget !== null) expect(i.rirTarget).toBeGreaterThanOrEqual(2);
    }
  });
  it('an older lifter with a strength goal keeps 5–8 reps and 3 sets on main lifts', () => {
    const main = lifts(plan(68, 27, 'strength')).filter((i) => i.role === 'anchor' || i.role === 'primary');
    expect(main.length).toBeGreaterThan(0);
    for (const i of main) {
      expect(i.sets).toBeLessThanOrEqual(3);
      expect(i.repsMin).toBeGreaterThanOrEqual(5);
    }
  });
  it('BMI 30+: every set at least 2 reps short of failure', () => {
    for (const i of lifts(plan(35, 34, 'muscle_gain'))) if (i.rirTarget !== null) expect(i.rirTarget).toBeGreaterThanOrEqual(2);
  });
  it('a younger person, or no age given, gets the same plan as before', () => {
    expect(plan(30, 24)).toEqual(plan(undefined, null));
  });
  it('Why says so', () => {
    expect(personNote(30, 24)).toBeNull();
    expect(personNote(65, null)).toMatch(/2 sets/);
    const why = explainPlan({ program: plan(66, 26), catalog, goals: ['maintenance'], primaryGoal: 'maintenance', experience: 'intermediate', focusAreas: [], daysPerWeek: 3, sessionMinutes: 60, venue: 'gym', gymCtx: gym, homeCtx: null, ageYears: 66, bmi: 26 });
    expect(JSON.stringify(why)).toMatch(/Set for your age/);
  });
});
