/**
 * "Why this plan?" must describe the plan that was built: the same priority
 * areas (at most three, also for older profiles that stored more), and sentences
 * that match the chart rows (what went up, stayed, or went down).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Target } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, explainPlan, priorityAreas, PRIORITY_AREAS, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };

const cases: { name: string; focus: Target[]; days: number; mins: number; venue: 'gym' | 'home' }[] = [
  { name: 'legacy profile with four stored targets', focus: ['chest', 'side_delts', 'biceps', 'lats'], days: 6, mins: 60, venue: 'gym' },
  { name: 'chest + shoulders', focus: ['chest', 'side_delts'], days: 6, mins: 60, venue: 'gym' },
  { name: 'back first', focus: ['lats'], days: 4, mins: 45, venue: 'gym' },
  { name: 'glutes at home, 45 min', focus: ['glutes'], days: 4, mins: 45, venue: 'home' },
  { name: 'balanced', focus: [], days: 3, mins: 60, venue: 'gym' },
  { name: 'glutes + front thighs + hamstrings, gym', focus: ['glutes', 'quads', 'hamstrings'], days: 4, mins: 60, venue: 'gym' },
  { name: 'glutes + front thighs + hamstrings, home mini bands', focus: ['glutes', 'quads', 'hamstrings'], days: 3, mins: 45, venue: 'home' },
  { name: 'chest + back + arms, 45 min', focus: ['chest', 'lats', 'biceps'], days: 4, mins: 45, venue: 'gym' },
];

describe('Why this plan? agrees with the plan and with itself', () => {
  it('priorityAreas keeps at most three, in the stored order', () => {
    expect(priorityAreas(['chest', 'side_delts', 'biceps', 'lats'])).toEqual(['chest', 'shoulders', 'arms']);
    expect(priorityAreas(['glutes', 'quads', 'hamstrings'])).toEqual(['glutes', 'legs', 'hamstrings']);
    expect(priorityAreas(['lats', 'upper_back'])).toEqual(['back']);
  });

  for (const c of cases) {
    it(c.name, () => {
      const input = { daysPerWeek: c.days, experience: 'experienced' as const, primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], gymCtx: c.venue === 'gym' ? gym : null, homeCtx: c.venue === 'home' ? home : null, catalog, sessionMinutes: c.mins };
      const program = composeFromTemplate({ ...input, focusAreas: c.focus });
      const why = explainPlan({ program, catalog, goals: input.goals, primaryGoal: input.primaryGoal, experience: input.experience, focusAreas: c.focus, daysPerWeek: c.days, sessionMinutes: c.mins, venue: c.venue, gymCtx: input.gymCtx, homeCtx: input.homeCtx });
      const areas = priorityAreas(c.focus);

      // Same priorities in the chart and the lines as the builder used.
      expect(why.coverage.filter((r) => r.priority).map((r) => r.key)).toEqual(areas);
      expect(why.lines.filter((l) => l.kind === 'priority').map((l) => l.title)).toEqual(areas.map((a) => `Priority: ${PRIORITY_AREAS[a].label}`));

      // Each priority line states the chart's own numbers.
      for (const r of why.coverage.filter((x) => x.priority)) {
        const line = why.lines.find((l) => l.title === `Priority: ${r.label}`)!;
        expect(line.detail).toContain(`${r.sets} sets a week`);
        if (r.sets !== r.balanced) expect(line.detail).toContain(`instead of ${r.balanced}`);
      }

      // The coverage sentence names exactly the non-priority rows that changed.
      const cov = why.lines.find((l) => l.kind === 'coverage')!;
      const others = why.coverage.filter((r) => !r.priority);
      if (areas.length === 0) {
        expect(cov.title).toBe('Balanced');
      } else {
        for (const r of others) {
          const named = cov.detail.toLowerCase().includes(`${r.label.toLowerCase()} ${r.sets} vs ${r.balanced}`);
          expect(named, `${r.label} ${r.sets} vs ${r.balanced}: ${cov.detail}`).toBe(r.sets !== r.balanced);
        }
        const changed = others.some((r) => r.sets !== r.balanced);
        expect(cov.detail.includes('keeps its usual weekly sets')).toBe(!changed);
        expect(cov.detail.includes('a set less here and there')).toBe(others.some((r) => r.sets < r.balanced));
      }
    });
  }
});
