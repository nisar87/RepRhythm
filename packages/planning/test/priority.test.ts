/// <reference types="node" />
/** Priority muscles: meaningful extra weekly work, everything else covered, sessions still fit. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Restriction } from '@reprhythm/contracts';
import {
  AREA_TARGET, MAJOR_MUSCLES, PRIORITY_AREAS, catalogView, composeFromTemplate, explainPlan, slotSeconds, validateProgram, weeklyCoverage,
  type PlanningContext, type PriorityArea,
} from '../src/index.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [], allowUnreviewed: true };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET, 'long_loop_band']), restrictions: [], hidden: [], allowUnreviewed: true };
const direct = (c: ReturnType<typeof weeklyCoverage>, area: PriorityArea) => PRIORITY_AREAS[area].targets.reduce((n, t) => n + (c[t]?.direct ?? 0), 0);

const CASES = [
  { venue: 'gym', ctx: gym, days: 4, mins: 60 },
  { venue: 'gym', ctx: gym, days: 5, mins: 60 },
  { venue: 'home', ctx: home, days: 4, mins: 45 },
] as const;

describe('priority areas', () => {
  for (const c of CASES) {
    const mk = (focus: PriorityArea[]) => composeFromTemplate({
      daysPerWeek: c.days, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: focus.map((a) => AREA_TARGET[a]),
      gymCtx: c.venue === 'gym' ? c.ctx : null, homeCtx: c.venue === 'home' ? c.ctx : null, catalog, sessionMinutes: c.mins,
    });
    const balanced = mk([]);
    const bc = weeklyCoverage(balanced, catalog, c.venue);
    const areas: PriorityArea[] = c.venue === 'gym' ? ['glutes', 'chest', 'back', 'arms', 'shoulders', 'legs', 'hamstrings'] : ['glutes', 'chest', 'legs', 'hamstrings'];
    it.each(areas)(`${c.venue} ${c.days} days, ${c.mins} min: %s gets ≥30% more, others keep their dose, sessions fit`, (area) => {
      const p = mk([area]);
      const pc = weeklyCoverage(p, catalog, c.venue);
      expect(direct(pc, area)).toBeGreaterThanOrEqual(direct(bc, area) * 1.3);
      expect(Math.max(...PRIORITY_AREAS[area].targets.map((t) => pc[t]?.sessions ?? 0))).toBeGreaterThanOrEqual(2);
      for (const m of MAJOR_MUSCLES) {
        expect(pc[m]?.sessions ?? 0, `${m} sessions`).toBeGreaterThanOrEqual(Math.min(2, bc[m]?.sessions ?? 0));
        expect(pc[m]?.direct ?? 0, `${m} sets`).toBeGreaterThanOrEqual(bc[m]?.direct ?? 0);
      }
      for (const s of p.slots) expect(slotSeconds(s, catalog) / 60, s.title).toBeLessThanOrEqual(c.mins);
      const check = validateProgram(p, { catalog, gymCtx: c.venue === 'gym' ? c.ctx : null, homeCtx: c.venue === 'home' ? c.ctx : null, sessionMinutes: c.mins });
      expect(check.ok ? [] : check.issues.map((i) => i.code)).toEqual([]);
    });
  }

  it('tight weeks still fit the time and keep every major muscle trained', () => {
    const p = composeFromTemplate({ daysPerWeek: 3, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: ['glutes'], gymCtx: gym, homeCtx: null, catalog, sessionMinutes: 45 });
    const pc = weeklyCoverage(p, catalog, 'gym');
    for (const s of p.slots) expect(slotSeconds(s, catalog) / 60).toBeLessThanOrEqual(45);
    for (const m of MAJOR_MUSCLES) expect(pc[m]?.sessions ?? 0, m).toBeGreaterThanOrEqual(2);
  });
});

describe('why this plan', () => {
  const straining: Restriction = { id: 'r', code: 'avoid_heavy_straining', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
  it('explains the split, priority, coverage, restriction and time from the inputs', () => {
    const g = { ...gym, restrictions: [straining] };
    const program = composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: ['glutes'], gymCtx: g, homeCtx: null, catalog, sessionMinutes: 60 });
    const why = explainPlan({ program, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: 'experienced', focusAreas: ['glutes'], daysPerWeek: 4, sessionMinutes: 60, venue: 'gym', gymCtx: g, homeCtx: null });
    const text = why.lines.map((l) => `${l.kind}: ${l.title} — ${l.detail}`).join('\n');
    expect(text).toMatch(/schedule: 4 days a week → an upper\/lower split/);
    expect(text).toMatch(/priority: Priority: Glutes — \d+ sets a week instead of \d+ \(\+\d+%\)/);
    expect(text).toMatch(/restriction: Avoid heavy straining — Leaves out .*Barbell/);
    expect(text).toMatch(/2 reps short of failure/);
    expect(text).toMatch(/time: Fits 60 min/);
    const glutes = why.coverage.find((c) => c.key === 'glutes')!;
    expect(glutes.priority).toBe(true);
    expect(glutes.sets).toBeGreaterThan(glutes.balanced);
    expect(why.minutes.max).toBeLessThanOrEqual(60);
  });
});
