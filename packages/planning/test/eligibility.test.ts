/**
 * Regression: a draft and an approved record share a display name. Only the
 * approved record (by id) may appear in a starter plan, a built workout, a
 * swap list, or a personalised plan.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, findSubstitutes, ineligibility, validateProgram, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const raw = [...load('gym'), ...load('home-bands')];

// Same names, different ids: the original ids stay drafts, an approved copy exists under a new id.
const DRAFTS = ['wide_grip_lat_pulldown', 'seated_dumbbell_shoulder_press'];
const records = raw.flatMap((e) => {
  if (!DRAFTS.includes(e.id)) return [asApproved(e)];
  const draft: Exercise = { ...e, review: { ...e.review, status: 'draft' } };
  const approved: Exercise = asApproved({ ...e, id: `${e.id}_v2` });
  return [draft, approved];
});
const catalog = catalogView(records);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const base = { daysPerWeek: 4, experience: 'experienced' as const, primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], gymCtx: gym, homeCtx: null, catalog, sessionMinutes: 60 };
const draftIds = new Set(DRAFTS);
const nameOf = (id: string) => catalog.get(id)!.name;

describe('draft vs approved with the same display name', () => {
  it('the fixture really has two records per name', () => {
    for (const id of DRAFTS) {
      expect(nameOf(id)).toBe(nameOf(`${id}_v2`));
      expect(ineligibility(catalog.get(id)!, gym)).toBe('not_prescribable');
      expect(ineligibility(catalog.get(`${id}_v2`)!, gym)).toBeNull();
    }
  });

  for (const focus of [[], ['lats', 'side_delts']] as const) {
    it(`starter plan and every built workout use only approved ids (focus: ${focus.join(',') || 'none'})`, () => {
      const body = composeFromTemplate({ ...base, focusAreas: [...focus] });
      const ids = body.slots.flatMap((s) => s.items.flatMap((i) => [i.gymExerciseId, i.homeExerciseId])).filter((x): x is string => !!x);
      expect(ids.filter((i) => draftIds.has(i))).toEqual([]);
      for (let s = 0; s < body.slots.length; s++) {
        const w = buildWorkout({ program: body, slotIndex: s, week: 1, ctx: gym, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null });
        expect(w.items.map((i) => i.exerciseId).filter((i) => draftIds.has(i))).toEqual([]);
      }
    });
  }

  it('swap lists never offer the draft, even when swapping away from its approved twin', () => {
    for (const id of DRAFTS) {
      const from = catalog.get(`${id}_v2`)!;
      const subs = findSubstitutes({ from, role: 'secondary', ctx: gym, catalog, limit: 50 }).map((e) => e.id);
      expect(subs.length).toBeGreaterThan(0);
      expect(subs.filter((s) => draftIds.has(s))).toEqual([]);
    }
  });

  it('a user swap pointing at the draft id is not honoured', () => {
    const body = composeFromTemplate({ ...base, focusAreas: [] });
    const s = body.slots.findIndex((sl) => sl.items.some((i) => i.pattern === 'vertical_pull'));
    expect(s).toBeGreaterThanOrEqual(0);
    const item = body.slots[s]!.items.find((i) => i.pattern === 'vertical_pull')!;
    // Control: the approved twin is honoured as a swap; the draft is not.
    const ok = buildWorkout({ program: body, slotIndex: s, week: 1, ctx: gym, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null, swaps: { [item.key]: 'wide_grip_lat_pulldown_v2' } });
    expect(ok.items.map((i) => i.exerciseId)).toContain('wide_grip_lat_pulldown_v2');
    const w = buildWorkout({ program: body, slotIndex: s, week: 1, ctx: gym, catalog, historyFor: () => [], bandLevels: { mini: [], long: [] }, minutesCap: null, swaps: { [item.key]: 'wide_grip_lat_pulldown' } });
    expect(w.items.map((i) => i.exerciseId)).not.toContain('wide_grip_lat_pulldown');
  });

  it('a personalised plan naming the draft id is rejected', () => {
    const body = composeFromTemplate({ ...base, focusAreas: [] });
    const bad = structuredClone(body);
    const item = bad.slots.flatMap((s) => s.items).find((i) => i.pattern === 'vertical_pull')!;
    item.gymExerciseId = 'wide_grip_lat_pulldown';
    const good = structuredClone(bad);
    good.slots.flatMap((s) => s.items).find((i) => i.pattern === 'vertical_pull')!.gymExerciseId = 'wide_grip_lat_pulldown_v2';
    const r = validateProgram(bad, { catalog, gymCtx: gym, homeCtx: null, sessionMinutes: 75 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.issues.some((i) => i.code === 'unpublished' && i.message.includes('wide_grip_lat_pulldown '))).toBe(true);
    const rg = validateProgram(good, { catalog, gymCtx: gym, homeCtx: null, sessionMinutes: 75 });
    expect(rg.ok ? [] : rg.issues).toEqual([]);
  });
});
