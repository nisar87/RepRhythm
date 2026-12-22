/// <reference types="node" />
/** Priority muscles: meaningful extra weekly work, everything else covered, sessions still fit. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Restriction } from '@reprhythm/contracts';
import {
  AREA_TARGET, MAJOR_MUSCLES, PRIORITY_AREAS, areaKey, buildWorkout, catalogView, composeFromTemplate, explainPlan, slotSeconds, validateProgram, weeklyCoverage,
  type PlanningContext, type PriorityArea,
} from '../src/index.js';
import { asApproved } from './approved.js';
import { doseFloor } from './dose-floor.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET, 'long_loop_band']), restrictions: [], hidden: [] };
const direct = (c: ReturnType<typeof weeklyCoverage>, area: PriorityArea) => c[areaKey(area)]?.direct ?? 0;

const CASES = [
  { venue: 'gym', ctx: gym, days: 4, mins: 60 },
  { venue: 'gym', ctx: gym, days: 5, mins: 60 },
  { venue: 'home', ctx: home, days: 4, mins: 45 },
  { venue: 'home', ctx: home, days: 4, mins: 60 },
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
    it.each(areas)(`${c.venue} ${c.days} days, ${c.mins} min: %s gets ≥30% more, others keep a maintaining dose, sessions fit`, (area) => {
      const p = mk([area]);
      const pc = weeklyCoverage(p, catalog, c.venue);
      // +30% or more, unless every session is already full (Why then says time is the limit).
      const why = explainPlan({ program: p, catalog, goals: ["muscle_gain"], primaryGoal: "muscle_gain", experience: "intermediate", focusAreas: [AREA_TARGET[area]], daysPerWeek: c.days, sessionMinutes: c.mins, venue: c.venue, gymCtx: c.venue === "gym" ? c.ctx : null, homeCtx: c.venue === "home" ? c.ctx : null });
      const line = why.lines.find((l) => l.kind === "priority")!.detail;
      if (direct(pc, area) < direct(bc, area) * 1.3) expect(line).toMatch(/session time leaves no room/);
      // A balanced home week of 4 × 45 min is full once a long band covers every movement (a pulldown
      // as well as a row): the priority keeps its dose and Why says time is the limit. With 60 min it gets more.
      if (c.venue === 'home' && c.mins === 45) expect(direct(pc, area)).toBeGreaterThanOrEqual(direct(bc, area));
      else expect(direct(pc, area)).toBeGreaterThan(direct(bc, area));
      expect(Math.max(...PRIORITY_AREAS[area].targets.map((t) => pc[t]?.sessions ?? 0))).toBeGreaterThanOrEqual(2);
      for (const m of MAJOR_MUSCLES) {
        expect(pc[m]?.sessions ?? 0, `${m} sessions`).toBeGreaterThanOrEqual(Math.min(2, bc[m]?.sessions ?? 0));
        expect(pc[m]?.direct ?? 0, `${m} sets`).toBeGreaterThanOrEqual(doseFloor(m, bc[m]?.direct ?? 0, PRIORITY_AREAS[area].targets));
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

describe('mini bands only at home', () => {
  const mini: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };
  const program = composeFromTemplate({ daysPerWeek: 4, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: null, homeCtx: mini, catalog, sessionMinutes: 45 });
  it('keeps the upper back trained with lighter floor raises instead of dropping rows', () => {
    const cov = weeklyCoverage(program, catalog, 'home');
    expect(cov.upper_back?.direct ?? 0).toBeGreaterThanOrEqual(6);
    expect(cov.upper_back?.sessions ?? 0).toBeGreaterThanOrEqual(2);
    const check = validateProgram(program, { catalog, gymCtx: null, homeCtx: mini, sessionMinutes: 45 });
    expect(check.ok, JSON.stringify(check.ok ? '' : check.issues)).toBe(true);
  });
  it('a gym plan done at home: rows get a lighter stand-in, never curls for a pulldown', () => {
    const gp = composeFromTemplate({ daysPerWeek: 4, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: gym, homeCtx: mini, catalog, sessionMinutes: 60 });
    const w = buildWorkout({ program: gp, slotIndex: 0, week: 1, ctx: mini, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
    const stand = w.items.filter((i) => w.explanation.some((e) => e.startsWith(`${i.name} stands in`)));
    expect(stand.length).toBeGreaterThan(0);
    for (const i of stand) {
      expect(i.role).toBe('accessory');
      expect(i.repsMin).toBe(10);
      expect(catalog.get(i.exerciseId)!.primaryTargets).not.toContain('biceps');
    }
    expect(new Set(w.items.map((i) => i.exerciseId)).size).toBe(w.items.length);
  });
  it('the explanation names muscles this kit cannot load', () => {
    const why = explainPlan({ program, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: 'intermediate', focusAreas: [], daysPerWeek: 4, sessionMinutes: 45, venue: 'home', gymCtx: null, homeCtx: mini });
    const eq = why.lines.find((l) => l.kind === 'equipment')!;
    // The mini-band pulldown loads lats now; no curl fits a mini loop, so biceps stay a kit limit.
    expect(eq.detail).toMatch(/biceps/);
    expect(eq.detail).not.toMatch(/lats/);
    expect(eq.detail).toMatch(/long band/);
    expect(weeklyCoverage(program, catalog, 'home').lats?.direct ?? 0).toBeGreaterThan(0);
  });
  it('a glute priority adds a meaningful but bounded dose, each set counted once', () => {
    const p = composeFromTemplate({ daysPerWeek: 4, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: ['glutes'], gymCtx: null, homeCtx: mini, catalog, sessionMinutes: 45 });
    const b = direct(weeklyCoverage(program, catalog, 'home'), 'glutes');
    const a = direct(weeklyCoverage(p, catalog, 'home'), 'glutes');
    expect(a).toBeGreaterThan(b);
    if (a < b * 1.3) {
      // Every session is close to 45 min: Why must say time is the limit.
      const why = explainPlan({ program: p, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: 'intermediate', focusAreas: ['glutes'], daysPerWeek: 4, sessionMinutes: 45, venue: 'home', gymCtx: null, homeCtx: mini });
      expect(why.lines.find((l) => l.kind === 'priority')!.detail).toMatch(/session time leaves no room/);
    }
    expect(a - b).toBeLessThanOrEqual(12);
    // Hip thrusts train glutes and glute_med but count once for the area.
    const area = weeklyCoverage(p, catalog, 'home')[areaKey('glutes')]!.direct;
    const sum = (weeklyCoverage(p, catalog, 'home').glutes?.direct ?? 0) + (weeklyCoverage(p, catalog, 'home').glute_med?.direct ?? 0);
    expect(area).toBeLessThan(sum);
  });
});
