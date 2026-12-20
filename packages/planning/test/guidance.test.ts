/// <reference types="node" />
/** Reviewed guidance: stable ids, each with a source; the quality gate never rejects the reviewed templates for dose. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type Target } from '@reprhythm/contracts';
import { GUIDANCE_IDS, GUIDANCE_VERSION, TRAINING_GUIDANCE, catalogView, composeFromTemplate, planQualityIssues, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const batchSrc = readFileSync(new URL('../../../content/catalog/reviews/starter-batch-1.mjs', import.meta.url), 'utf8');
const BATCH = new Set([...batchSrc.split('export const BATCH = [')[1]!.split('];')[0]!.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]!));
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => BATCH.has(e.id)).map(asApproved));
const gym: PlanningContext = { setting: 'gym', inventory: new Set(['bodyweight', 'floor_mat', 'flat_bench', 'adjustable_bench', 'dumbbell', 'barbell', 'squat_rack', 'cable_station', 'lat_pulldown', 'leg_press', 'lying_leg_curl', 'leg_extension', 'chest_press_machine', 'shoulder_press_machine', 'seated_row_machine', 'pullup_bar', 'dip_station']), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band']), restrictions: [], hidden: [] };

describe('training guidance', () => {
  it('is versioned, with unique ids and a source for every rule', () => {
    expect(GUIDANCE_VERSION).toMatch(/^guidance-\d{4}-\d{2}-\d{2}[a-z]?$/);
    expect(new Set(GUIDANCE_IDS).size).toBe(GUIDANCE_IDS.length);
    for (const g of TRAINING_GUIDANCE) {
      expect(g.id).toMatch(/^G-[A-Z]+$/);
      expect(g.rule.length).toBeGreaterThan(20);
      expect(g.source.length).toBeGreaterThan(5);
      expect(g.cite.length).toBeGreaterThan(3);
    }
  });
  it.each([
    ['gym 6d60 experienced', 6, 60, 'experienced', ['chest', 'side_delts', 'biceps'] as Target[], gym],
    ['gym 3d60 intermediate', 3, 60, 'intermediate', [] as Target[], gym],
    ['home 3d45 beginner', 3, 45, 'beginner', [] as Target[], home],
  ] as const)('the quality gate accepts the reviewed %s template', (_n, days, mins, experience, focus, ctx) => {
    const input = { daysPerWeek: days, experience, primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], gymCtx: ctx.setting === 'gym' ? ctx : null, homeCtx: ctx.setting === 'home' ? ctx : null, catalog, sessionMinutes: mins };
    const plan = composeFromTemplate({ ...input, focusAreas: [...focus] });
    const balanced = composeFromTemplate({ ...input, focusAreas: [] });
    expect(planQualityIssues(plan, balanced, catalog, ctx.setting, [...focus]).filter((i) => i.startsWith('overdose_'))).toEqual([]);
  });
});
