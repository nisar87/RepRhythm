/// <reference types="node" />
/**
 * Saved restrictions must hold everywhere an exercise is chosen: the starter
 * plan, each day's workout (including fallbacks when a planned exercise is no
 * longer allowed) and every swap option. Uses the real starter catalog.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Goal, type Restriction, type RestrictionCode } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, findSubstitutes, rirFloor, RESTRICTION_RULES, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);

const restriction = (code: RestrictionCode): Restriction => ({ id: `r-${code}`, code, status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null });
const ctxFor = (setting: 'gym' | 'home', restrictions: Restriction[]): PlanningContext => ({
  setting,
  inventory: new Set(['bodyweight', ...(setting === 'gym' ? FULL_GYM_PRESET : [...HOME_BANDS_PRESET, 'long_loop_band'])]),
  restrictions,
  hidden: [],
});
const TAGGED = (Object.keys(RESTRICTION_RULES) as RestrictionCode[]).filter((c) => RESTRICTION_RULES[c].blocks.length > 0);
const GOALS: Goal[] = ['muscle_gain', 'fat_loss', 'strength', 'maintenance'];

function violations(ids: Iterable<string>, code: RestrictionCode): string[] {
  const blocked = RESTRICTION_RULES[code].blocks;
  return [...ids].filter((id) => catalog.get(id)!.demandTags.some((t) => blocked.includes(t))).map((id) => catalog.get(id)!.name);
}

describe('restrictions hold across plan, workouts, fallbacks and swaps', () => {
  for (const code of TAGGED) {
    it(`${code}: no blocked exercise anywhere`, () => {
      const rs = [restriction(code)];
      const gym = ctxFor('gym', rs);
      const home = ctxFor('home', rs);
      const seen = new Set<string>();
      for (const goal of GOALS) {
        for (const days of [3, 4, 5, 6]) {
          const program = composeFromTemplate({ daysPerWeek: days, experience: 'experienced', primaryGoal: goal, goals: [goal], focusAreas: [], gymCtx: gym, homeCtx: home, catalog });
          for (const slot of program.slots) for (const it of slot.items) for (const id of [it.gymExerciseId, it.homeExerciseId]) if (id) seen.add(id);
          for (const ctx of [gym, home]) {
            for (let s = 0; s < program.slots.length; s++) {
              const w = buildWorkout({ program, slotIndex: s, week: 1, ctx, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
              for (const item of w.items) {
                seen.add(item.exerciseId);
                for (const sub of findSubstitutes({ from: catalog.get(item.exerciseId)!, role: item.role, ctx, catalog, limit: 20 })) seen.add(sub.id);
              }
            }
          }
        }
      }
      expect(violations(seen, code)).toEqual([]);
    });
  }

  it('a plan made before the restriction falls back to allowed exercises', () => {
    const free = ctxFor('gym', []);
    const program = composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: 'strength', goals: ['strength'], focusAreas: [], gymCtx: free, homeCtx: null, catalog });
    const planned = program.slots.flatMap((s) => s.items.map((i) => i.gymExerciseId!));
    expect(violations(planned, 'avoid_heavy_straining').length).toBeGreaterThan(0); // the unrestricted plan uses heavy barbell lifts
    const strained = ctxFor('gym', [restriction('avoid_heavy_straining')]);
    for (let s = 0; s < program.slots.length; s++) {
      const w = buildWorkout({ program, slotIndex: s, week: 1, ctx: strained, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
      expect(violations(w.items.map((i) => i.exerciseId), 'avoid_heavy_straining')).toEqual([]);
      expect(w.items.length).toBeGreaterThanOrEqual(program.slots[s]!.items.length - 1); // replaced, not just dropped
    }
  });

  it('keeps at least 2 reps in reserve and adds a breathing cue when straining is to be avoided', () => {
    const rs = [restriction('avoid_heavy_straining')];
    expect(rirFloor(rs)).toBe(2);
    expect(rirFloor([{ ...rs[0]!, status: 'resolved' }])).toBe(0);
    const ctx = ctxFor('gym', rs);
    const program = composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: ctx, homeCtx: null, catalog });
    for (let s = 0; s < program.slots.length; s++) {
      const w = buildWorkout({ program, slotIndex: s, week: 1, ctx, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
      for (const item of w.items) if (item.rirTarget !== null) expect(item.rirTarget, item.name).toBeGreaterThanOrEqual(2);
      expect(w.items.some((i) => i.notes.some((n) => /breathing/.test(n)))).toBe(true);
    }
  });
});

describe('home sessions keep their dose with limited kit', () => {
  const home = ctxFor('home', []);
  home.inventory = new Set(['bodyweight', ...HOME_BANDS_PRESET, 'long_loop_band']); // no door anchor: only one band row
  const gym = ctxFor('gym', []);
  it.each([['home only', null], ['gym and home', gym]] as const)('%s: rows lost for lack of kit move their sets, never duplicate', (_label, gymCtx) => {
    const program = composeFromTemplate({ daysPerWeek: 5, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx, homeCtx: home, catalog });
    for (let s = 0; s < program.slots.length; s++) {
      const w = buildWorkout({ program, slotIndex: s, week: 1, ctx: home, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
      const ids = w.items.map((i) => i.exerciseId);
      expect(new Set(ids).size, `${w.title} repeats an exercise`).toBe(ids.length);
      for (const i of w.items) expect(i.sets).toBeLessThanOrEqual(5);
      if (w.slotCode === 'PULL') {
        const rowSets = w.items.filter((i) => catalog.get(i.exerciseId)!.patterns.includes('horizontal_pull')).reduce((n, i) => n + i.sets, 0);
        expect(rowSets).toBeGreaterThanOrEqual(5);
      }
    }
  });
});
