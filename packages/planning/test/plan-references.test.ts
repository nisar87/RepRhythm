/// <reference types="node" />
/**
 * Every exercise id in an activated plan resolves to the approved record it
 * names: the workout shows that record's name, version, cues and illustration.
 * Draft, unknown and kit-incompatible ids are rejected before activation, and
 * swaps offer only approved, eligible records. Uses the merged catalog with
 * only the reviewed batches approved, as on staging.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type ProgramBody, type Restriction } from '@reprhythm/contracts';
import { buildWorkout, catalogView, composeFromTemplate, findSubstitutes, isEligible, validateProgram, type PlanningContext } from '../src/index.js';
import { approvedIds } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const APPROVED = approvedIds();
const records = [...load('gym'), ...load('home-bands')];
const catalog = catalogView(records.map((e) => (APPROVED.has(e.id) ? { ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' as const } } : e)));
const hbp: Restriction = { id: 'r', code: 'high_blood_pressure', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
const gym: PlanningContext = { setting: 'gym', inventory: new Set(['bodyweight', 'floor_mat', 'flat_bench', 'adjustable_bench', 'dumbbell', 'cable_station', 'lat_pulldown', 'seated_row_machine', 'chest_supported_row_machine', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'hip_thrust_machine', 'standing_calf_raise_machine', 'pullup_bar', 'rear_delt_machine', 'pec_deck']), restrictions: [hbp], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band']), restrictions: [], hidden: [] };
const base = { daysPerWeek: 3, experience: 'beginner' as const, primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], catalog, sessionMinutes: 45, focusAreas: [] };
const cases = [
  { name: 'gym with high blood pressure', body: composeFromTemplate({ ...base, daysPerWeek: 6, experience: 'experienced', sessionMinutes: 60, gymCtx: gym, homeCtx: null }), ctx: gym, venue: 'gym' as const },
  { name: 'home mini bands', body: composeFromTemplate({ ...base, gymCtx: null, homeCtx: home }), ctx: home, venue: 'home' as const },
];
const idKey = (v: 'gym' | 'home') => (v === 'gym' ? 'gymExerciseId' : 'homeExerciseId');
const firstLift = (b: ProgramBody, v: 'gym' | 'home') => b.slots[0]!.items.find((i) => i.role !== 'warmup' && i[idKey(v)])!;

describe.each(cases)('$name: plan references', ({ body, ctx, venue }) => {
  const v = { catalog, gymCtx: venue === 'gym' ? ctx : null, homeCtx: venue === 'home' ? ctx : null, sessionMinutes: base.sessionMinutes };
  const reject = (mutate: (b: ProgramBody) => void, cat = catalog) => {
    const bad = structuredClone(body);
    mutate(bad);
    const r = validateProgram(bad, { ...v, catalog: cat, sessionMinutes: 90 });
    return r.ok ? [] : r.issues.map((i) => i.code);
  };

  it('the starter plan validates and names only approved, eligible records', () => {
    expect(validateProgram(body, { ...v, sessionMinutes: 90 }).ok).toBe(true);
    for (const s of body.slots) for (const i of s.items) {
      const id = i[idKey(venue)];
      if (!id) continue;
      const e = catalog.get(id)!;
      expect(e, id).toBeTruthy();
      expect(APPROVED.has(id), id).toBe(true);
      expect(isEligible(e, ctx), id).toBe(true);
    }
  });

  it('each workout item carries its own record: version, name, cues, setup, illustration', () => {
    for (let s = 0; s < body.slots.length; s++) {
      const w = buildWorkout({ program: body, slotIndex: s, week: 1, ctx, catalog, historyFor: () => [], bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] }, minutesCap: null });
      for (const it of w.items) {
        const e = catalog.get(it.exerciseId)!;
        expect(APPROVED.has(it.exerciseId), it.exerciseId).toBe(true);
        expect(it.exerciseVersion).toBe(e.version);
        expect(it.name).toBe(e.name);
        expect(it.cues).toEqual(e.instructions.cues);
        expect(it.setup).toEqual(e.instructions.setup);
        expect(it.pose).toEqual(e.media.pose ?? null);
        expect(it.pose, `${it.exerciseId} has an illustration`).not.toBeNull();
      }
    }
  });

  it('rejects a draft id', () => {
    // Every record that fits this kit may be approved by now: demote one to draft in a copy of the catalog.
    const used = new Set(body.slots.flatMap((s) => s.items.map((i) => i[idKey(venue)])));
    const draft = records.find((e) => !used.has(e.id) && isEligible({ ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' } }, ctx))!;
    expect(draft).toBeTruthy();
    const withDraft = catalogView(records.map((e) => (APPROVED.has(e.id) && e.id !== draft.id ? { ...e, demandTagsReviewed: true, review: { ...e.review, status: 'approved' as const } } : { ...e, review: { ...e.review, status: 'draft' as const } })));
    expect(reject((b) => { firstLift(b, venue)[idKey(venue)] = draft.id; }, withDraft)).toContain('unpublished');
  });

  it('rejects an unknown id', () => {
    expect(reject((b) => { firstLift(b, venue)[idKey(venue)] = 'made_up_exercise'; })).toContain('unknown_exercise');
  });

  it('rejects an approved id the kit cannot do', () => {
    const wrongKit = [...APPROVED].map((id) => catalog.get(id)!).find((e) => e && !isEligible(e, ctx) && e.equipment.every((alt) => alt.some((x) => !ctx.inventory.has(x))))!;
    expect(wrongKit, 'an approved exercise needing other kit').toBeTruthy();
    const codes = reject((b) => { firstLift(b, venue)[idKey(venue)] = wrongKit.id; });
    expect(codes.some((c) => c === 'missing_equipment' || c === 'wrong_setting'), codes.join(',')).toBe(true);
  });

  it('rejects an id that was not on the shortlist sent to Claude', () => {
    const r = validateProgram(body, { ...v, sessionMinutes: 90, allowlist: new Set(['push_up']) });
    expect(r.ok ? [] : r.issues.map((i) => i.code)).toContain('not_in_allowlist');
  });

  it('swaps offer only approved, eligible records', () => {
    const item = firstLift(body, venue);
    const from = catalog.get(item[idKey(venue)]!)!;
    const opts = findSubstitutes({ from, role: item.role, ctx, catalog, limit: 20 });
    for (const o of opts) {
      expect(APPROVED.has(o.id), o.id).toBe(true);
      expect(isEligible(o, ctx), o.id).toBe(true);
    }
  });
});
