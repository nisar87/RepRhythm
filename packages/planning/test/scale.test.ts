/// <reference types="node" />
/**
 * B18: the planner on a catalog of more than 1,000 valid records (the 887
 * imported Free Exercise DB records plus the starter release). Checks
 * indexing, search/substitution, shortlist size and per-request speed.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, findSubstitutes, isEligible, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const read = (p: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/${p}`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const records = [...read('imported/fedb.json'), ...read('starter/gym.json'), ...read('starter/home-bands.json')];
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };

describe('catalog at 1,000+ records (B18)', () => {
  it('loads and indexes over 1,000 valid, unique records quickly', () => {
    expect(records.length).toBeGreaterThan(1000);
    expect(new Set(records.map((r) => r.id)).size).toBe(records.length);
    const t = performance.now();
    const view = catalogView(records);
    expect(performance.now() - t).toBeLessThan(200);
    expect(view.all().length).toBe(records.length);
    expect(view.get('barbell_back_squat')?.name).toBe('Barbell Back Squat');
  });

  const view = catalogView(records);
  it('substitution search stays bounded and fast', () => {
    const from = view.get('barbell_back_squat')!;
    const t = performance.now();
    for (let i = 0; i < 50; i++) findSubstitutes({ from, role: 'anchor', ctx: gym, catalog: view, limit: 3 });
    expect((performance.now() - t) / 50).toBeLessThan(20);
    const opts = findSubstitutes({ from, role: 'anchor', ctx: gym, catalog: view, limit: 3 });
    expect(opts.length).toBeGreaterThan(0);
    expect(opts.length).toBeLessThanOrEqual(3);
  });

  it('the Claude shortlist only holds eligible records and is far smaller than the catalog at home', () => {
    const gymList = view.all().filter((e) => isEligible(e, gym));
    const homeList = view.all().filter((e) => isEligible(e, home));
    expect(homeList.length).toBeLessThan(records.length / 3);
    for (const e of homeList) expect(e.settings).toContain('home');
    // Shortlist items are ~150 bytes each; keep the request well under typical limits.
    expect(JSON.stringify(gymList.map((e) => ({ id: e.id, name: e.name, patterns: e.patterns }))).length).toBeLessThan(400_000);
  });

  it('composing a program and building a day stay within a request budget', () => {
    const t = performance.now();
    const program = composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: gym, homeCtx: home, catalog: view, sessionMinutes: 60 });
    const composeMs = performance.now() - t;
    const t2 = performance.now();
    for (let s = 0; s < program.slots.length; s++) {
      const w = buildWorkout({ program, slotIndex: s, week: 1, ctx: gym, catalog: view, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: 60 });
      expect(w.items.length).toBeGreaterThan(3);
      expect(w.estimatedMinutes).toBeLessThanOrEqual(60);
    }
    const buildMs = (performance.now() - t2) / program.slots.length;
    expect(composeMs).toBeLessThan(1000);
    expect(buildMs).toBeLessThan(50);
  });
});
