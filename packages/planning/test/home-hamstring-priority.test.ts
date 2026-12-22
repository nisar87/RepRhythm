/// <reference types="node" />
/**
 * Regression: with the two mini-band leg curls available, a balanced home week
 * already does more hamstring work, and a hamstring priority stopped adding
 * any (the add-on wanted a 'secondary' curl; the band curls are reviewed as
 * accessories, so the extra work was silently dropped). Fixture promotes both
 * curls; the live records stay in draft until reviewed.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, HOME_BANDS_PRESET } from '@reprhythm/contracts';
import { doseFloor } from './dose-floor.js';
import { MAJOR_MUSCLES, PRIORITY_AREAS, areaKey, catalogView, composeFromTemplate, explainPlan, slotSeconds, weeklyCoverage, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const CURLS = ['mini_band_prone_leg_curl', 'mini_band_standing_leg_curl'];
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const miniOnly: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };
const withLong: PlanningContext = { ...miniOnly, inventory: new Set([...miniOnly.inventory, 'long_loop_band']) };

const scenarios = [miniOnly, withLong].flatMap((ctx) => [2, 3, 4, 5].flatMap((days) => [45, 60].flatMap((mins) => (['beginner', 'intermediate'] as const).map((experience) => ({ ctx, days, mins, experience, label: `${ctx === miniOnly ? 'mini bands' : '+ long band'} ${days}×${mins} ${experience}` })))));

describe('home hamstring priority with both band curls available', () => {
  it('the fixture really makes the curls available and raises the balanced baseline', () => {
    const b = composeFromTemplate({ daysPerWeek: 4, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: null, homeCtx: withLong, catalog, sessionMinutes: 45 });
    expect(b.slots.flatMap((s) => s.items.map((i) => i.homeExerciseId)).some((id) => CURLS.includes(id!))).toBe(true);
  });
  it.each(scenarios)('$label: extra hamstring work when time and exercises allow, others stay balanced, or Why names the reason', ({ ctx, days, mins, experience }) => {
    const mk = (focus: 'hamstrings'[]) => composeFromTemplate({ daysPerWeek: days, experience, primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: focus, gymCtx: null, homeCtx: ctx, catalog, sessionMinutes: mins });
    const bal = mk([]);
    const pri = mk(['hamstrings']);
    const bc = weeklyCoverage(bal, catalog, 'home');
    const pc = weeklyCoverage(pri, catalog, 'home');
    const key = areaKey('hamstrings');
    for (const s of pri.slots) expect(slotSeconds(s, catalog) / 60).toBeLessThanOrEqual(mins + 0.5);
    for (const m of MAJOR_MUSCLES) if (m !== 'hamstrings' && m !== 'glutes') expect(pc[m]?.direct ?? 0, m).toBeGreaterThanOrEqual(doseFloor(m, bc[m]?.direct ?? 0, PRIORITY_AREAS.hamstrings.targets));
    const added = (pc[key]?.direct ?? 0) - (bc[key]?.direct ?? 0);
    const why = explainPlan({ program: pri, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience, focusAreas: ['hamstrings'], daysPerWeek: days, sessionMinutes: mins, venue: 'home', gymCtx: null, homeCtx: ctx });
    const line = why.lines.find((l) => l.kind === 'priority')!.detail;
    if (added > 0) expect(line).toMatch(/instead of/);
    else expect(line, `no extra work: ${line}`).toMatch(/session time|no room|no other|your kit|equipment/i);
    // Where there is room in the week, the priority must get the work.
    const spare = Math.max(...pri.slots.map((s) => mins - slotSeconds(s, catalog) / 60));
    if (spare >= 8) expect(added, `spare ${spare.toFixed(0)} min`).toBeGreaterThan(0);
  });
});
