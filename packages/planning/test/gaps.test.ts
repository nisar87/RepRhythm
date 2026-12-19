/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, gapCause, gapRecords, kitCategories, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };

const mini: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };

describe('runtime coverage gaps (B10)', () => {
  const gp = composeFromTemplate({ daysPerWeek: 4, experience: 'intermediate', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: gym, homeCtx: mini, catalog, sessionMinutes: 60 });
  const w = buildWorkout({ program: gp, slotIndex: 0, week: 1, ctx: mini, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });

  it('a gym plan done with mini bands reports the movements nothing here can fill', () => {
    expect(w.gaps.length).toBeGreaterThan(0);
    for (const g of w.gaps) expect(['moved', 'stand_in', 'lost']).toContain(g.outcome);
    expect(w.gaps.some((g) => g.pattern === 'vertical_pull' || g.pattern === 'horizontal_pull')).toBe(true);
  });

  it('records are generalized and carry no personal data', () => {
    const recs = gapRecords(w.gaps, { catalogRevision: 7, setting: 'home', equipment: [...mini.inventory] as never, minutes: 47, experience: 'intermediate' });
    expect(recs.length).toBeGreaterThan(0);
    const text = JSON.stringify(recs);
    for (const forbidden of ['account', 'name', 'note', 'date', 'weightKg', 'waist', 'restrictionCode', 'avoid_heavy_straining', 'high_blood_pressure', 'diabetes']) expect(text).not.toContain(forbidden);
    for (const r of recs) {
      expect(Object.keys(r.data).sort()).toEqual(['catalogRevision', 'cause', 'experience', 'kit', 'outcome', 'pattern', 'role', 'setting', 'target', 'timeBand']);
      expect(r.data.timeBand).toBe('46-60');
      expect(r.data.experience).toBe('some');
      expect(r.key).not.toContain('7|'); // the revision is not part of the key
    }
  });

  it('de-duplicates identical gaps and keeps the key stable across catalog revisions', () => {
    const a = gapRecords([...w.gaps, ...w.gaps], { catalogRevision: 1, setting: 'home', equipment: ['mini_loop_band'], minutes: 45, experience: 'beginner' });
    const b = gapRecords(w.gaps, { catalogRevision: 2, setting: 'home', equipment: ['mini_loop_band'], minutes: 45, experience: 'beginner' });
    expect(a.map((r) => r.key)).toEqual(b.map((r) => r.key));
    expect(new Set(a.map((r) => r.key)).size).toBe(a.length);
  });

  it('personal limits become a generic cause; hidden exercises are not gaps', () => {
    expect(gapCause('restriction_blocked')).toBe('restriction');
    expect(gapCause('pain_blocked')).toBe('restriction');
    expect(gapCause('hidden')).toBeNull();
    expect(gapRecords([{ role: 'primary', pattern: 'squat', target: 'quads', reason: 'hidden', outcome: 'moved' }], { catalogRevision: 1, setting: 'gym', equipment: [], minutes: 60, experience: 'experienced' })).toEqual([]);
  });

  it('kit is reduced to coarse categories', () => {
    expect(kitCategories(['mini_loop_band', 'chair', 'leg_press', 'lat_pulldown', 'floor_mat'])).toEqual(['bodyweight', 'cable', 'chair', 'machines', 'mini_band']);
  });
});
