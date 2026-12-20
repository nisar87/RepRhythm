/**
 * Three priority areas: each one gets more weekly direct sets than a balanced
 * week, over at least two sessions; every major muscle keeps at least two
 * sessions (where a balanced week had them); every session stays valid and
 * within its time.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Experience } from '@reprhythm/contracts';
import { AREA_TARGET, MAJOR_MUSCLES, areaKey, catalogView, composeFromTemplate, slotSeconds, validateProgram, weeklyCoverage, type PlanningContext, type PriorityArea } from '../src/index.js';
import { asPriorityBaseline } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asPriorityBaseline(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const miniBands: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };

const LEGS: PriorityArea[] = ['glutes', 'legs', 'hamstrings'];
const CASES: { venue: 'gym' | 'home'; days: number; mins: number; exp: Experience; areas: PriorityArea[] }[] = [
  ...[3, 4, 5, 6].flatMap((days) => [60, 75].map((mins) => ({ venue: 'gym' as const, days, mins, exp: 'intermediate' as const, areas: LEGS }))),
  ...[2, 3, 4].flatMap((days) => [45, 60].map((mins) => ({ venue: 'home' as const, days, mins, exp: 'beginner' as const, areas: LEGS }))),
  { venue: 'gym', days: 4, mins: 60, exp: 'experienced', areas: ['chest', 'back', 'arms'] },
  { venue: 'gym', days: 5, mins: 60, exp: 'intermediate', areas: ['shoulders', 'glutes', 'core'] },
  { venue: 'home', days: 3, mins: 45, exp: 'beginner', areas: ['glutes', 'chest', 'shoulders'] },
];

describe('three priority areas', () => {
  it.each(CASES)('$venue $days days, $mins min, $exp: $areas', (c) => {
    const ctx = c.venue === 'gym' ? gym : miniBands;
    const mk = (focus: PriorityArea[]) => composeFromTemplate({
      daysPerWeek: c.days, experience: c.exp, primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: focus.map((a) => AREA_TARGET[a]),
      gymCtx: c.venue === 'gym' ? ctx : null, homeCtx: c.venue === 'home' ? ctx : null, catalog, sessionMinutes: c.mins,
    });
    const bc = weeklyCoverage(mk([]), catalog, c.venue);
    const p = mk(c.areas);
    const pc = weeklyCoverage(p, catalog, c.venue);
    for (const a of c.areas) {
      expect(pc[areaKey(a)]?.direct ?? 0, `${a} sets`).toBeGreaterThan(bc[areaKey(a)]?.direct ?? 0);
      expect(pc[areaKey(a)]?.sessions ?? 0, `${a} sessions`).toBeGreaterThanOrEqual(Math.min(2, c.days));
    }
    for (const m of MAJOR_MUSCLES) expect(pc[m]?.sessions ?? 0, `${m} sessions`).toBeGreaterThanOrEqual(Math.min(2, bc[m]?.sessions ?? 0));
    for (const s of p.slots) expect(s.items.length).toBeLessThanOrEqual(10);
    const v = validateProgram(p, { catalog, gymCtx: c.venue === 'gym' ? ctx : null, homeCtx: c.venue === 'home' ? ctx : null, sessionMinutes: c.mins });
    expect(v.ok ? [] : v.issues.map((i) => `${i.code} ${i.message}`)).toEqual([]);
    for (const s of p.slots) expect(slotSeconds(s, catalog) / 60, s.title).toBeLessThanOrEqual(c.mins + 2);
  });
});
