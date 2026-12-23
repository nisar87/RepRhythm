/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, type Target } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, resolveItemExercise, type PlanningContext } from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const B = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => B.has(e.id)).map(asApproved));
const ctx: PlanningContext = { setting: 'gym', inventory: new Set([...FULL_GYM_PRESET, 'bodyweight', 'floor_mat']), restrictions: [], hidden: [] };
const direct = (focus: Target[], days: number, mins: number, m: Target) => {
  const body = composeFromTemplate({ daysPerWeek: days, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: focus, gymCtx: ctx, homeCtx: null, catalog, sessionMinutes: mins });
  let n = 0; const days_: string[] = [];
  for (const s of body.slots) for (const i of s.items) { const e = resolveItemExercise(i, { ctx, catalog }).exercise; if (e?.primaryTargets.includes(m)) { n += i.sets; days_.push(s.title); } }
  return { n, days: new Set(days_).size };
};

describe('a priority muscle gets at least the coach panels’ direct dose', () => {
  it('experienced, 6 days of 45 min, biceps: at least 8 direct sets over 2+ days, well above no priority', () => {
    const p = direct(['biceps'], 6, 45, 'biceps');
    const none = direct([], 6, 45, 'biceps');
    expect(p.n).toBeGreaterThanOrEqual(8);
    expect(p.days).toBeGreaterThanOrEqual(2);
    expect(p.n - none.n).toBeGreaterThanOrEqual(4);
  });
  it('choosing biceps does not add triceps work beyond the usual', () => {
    expect(direct(['biceps'], 6, 45, 'triceps').n - direct([], 6, 45, 'triceps').n).toBeLessThanOrEqual(3);
  });
});
