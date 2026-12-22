/// <reference types="node" />
/** D-39: block-to-block rotation keeps every invariant a manual swap keeps, on the real approved catalog. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type Experience, type ProgramBody, type RestrictionCode } from '@reprhythm/contracts';
import {
  ROTATION_EVERY, addDays, holdsLoad, programPools, blockChanges, buildWorkout, catalogView, composeFromTemplate, isEligible, patternAccepts, rotatedBody, rotationFor,
  type ExerciseHistoryEntry, type PlanningContext,
} from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const BATCH = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => BATCH.has(e.id)).map(asApproved));
const gym: PlanningContext = { setting: 'gym', inventory: new Set(['bodyweight', 'floor_mat', 'flat_bench', 'adjustable_bench', 'dumbbell', 'barbell', 'squat_rack', 'cable_station', 'lat_pulldown', 'leg_press', 'lying_leg_curl', 'leg_extension', 'chest_press_machine', 'shoulder_press_machine', 'seated_row_machine', 'pullup_bar', 'dip_station']), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band', 'dumbbell']), restrictions: [], hidden: [] };
const START = '2026-01-05';
const none = (_id: string): readonly ExerciseHistoryEntry[] => [];

function plan(days: number, experience: Experience, ctx: PlanningContext): ProgramBody {
  return composeFromTemplate({ daysPerWeek: days, experience, primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: ctx.setting === 'gym' ? ctx : null, homeCtx: ctx.setting === 'home' ? ctx : null, catalog, sessionMinutes: 60 });
}
const withLimits = (ctx: PlanningContext, codes: RestrictionCode[]): PlanningContext => ({ ...ctx, restrictions: codes.map((code) => ({ id: `r-${code}`, code, status: 'active' as const, duration: 'ongoing' as const, note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-01-01', resolvedOn: null })) });

describe('exercise rotation between blocks', () => {
  const body = plan(4, 'experienced', gym);
  const at = (block: number, slotIndex: number, ctx = gym, historyFor = none) => rotationFor({ program: body, startDate: START, block, slotIndex, ctx, catalog, historyFor });

  it('changes nothing in the first block', () => {
    for (let s = 0; s < body.slots.length; s++) expect(at(1, s)).toEqual({});
  });

  it('rotates accessories every block, secondary lifts every 2, main lifts every 3', () => {
    const changedRoles = (block: number) => new Set(body.slots.flatMap((slot, s) => Object.keys(at(block, s)).map((k) => slot.items.find((i) => i.key === k)!.role)));
    expect(changedRoles(2).has('accessory')).toBe(true);
    for (const r of changedRoles(2)) expect(r).toBe('accessory');
    for (const r of changedRoles(3)) expect(['accessory', 'secondary']).toContain(r);
    const b4 = changedRoles(4);
    expect([...b4].some((r) => r === 'anchor' || r === 'primary')).toBe(true);
  });

  it('is stable: the same block gives the same exercises', () => {
    for (let s = 0; s < body.slots.length; s++) expect(at(5, s)).toEqual(at(5, s));
  });

  it('moves a stalled main lift on at the next block instead of waiting', () => {
    const slot = body.slots[0]!;
    const main = slot.items.find((i) => i.role === 'anchor' || i.role === 'primary')!;
    const id = main.gymExerciseId!;
    // Three sessions in block 1 at the same load with no more reps, below the top of the range.
    const reps = main.repsMin ?? 6;
    const session = (d: number): ExerciseHistoryEntry => ({ workoutId: `w${d}`, localDate: addDays(START, d), effortFeedback: 'about_right', sets: [0, 1, 2].map((i) => ({ id: `s${d}${i}`, itemKey: main.key, exerciseId: id, setIndex: i, reps, loadKg: 80, bandLevel: null, durationSeconds: null, rir: 2, loggedAt: addDays(START, d) })) });
    const stalled = (e: string) => (e === id ? [session(25), session(18), session(11)] : []);
    expect(at(2, 0)[main.key]).toBeUndefined();
    expect(at(2, 0, gym, stalled)[main.key]?.fromId).toBe(id);
  });

  it.each([
    ['gym 4d experienced', 4, 'experienced', gym, []],
    ['gym 3d intermediate', 3, 'intermediate', gym, []],
    ['gym 5d experienced, avoid straining + pain', 5, 'experienced', gym, ['avoid_heavy_straining', 'pain_injury']],
    ['home 3d returning', 3, 'returning', home, []],
    ['home 4d intermediate, no floor work + no jumping', 4, 'intermediate', home, ['no_floor_work', 'no_jumping']],
    ['gym 2d beginner', 2, 'beginner', gym, []],
    ['gym 6d experienced', 6, 'experienced', gym, []],
  ] as const)('keeps every swap rule over 8 blocks: %s', (_n, days, experience, base, codes) => {
    const ctx = withLimits(base, [...codes] as RestrictionCode[]);
    const p = plan(days, experience, ctx);
    for (let block = 1; block <= 8; block++) {
      for (let s = 0; s < p.slots.length; s++) {
        const slot = p.slots[s]!;
        const rot = rotationFor({ program: p, startDate: START, block, slotIndex: s, ctx, catalog, historyFor: none });
        for (const [key, r] of Object.entries(rot)) {
          const item = slot.items.find((i) => i.key === key)!;
          const e = catalog.get(r.exerciseId)!;
          expect(ROTATION_EVERY[item.role], `${item.role} never rotates`).toBeDefined();
          expect(isEligible(e, ctx), `${e.id} eligible`).toBe(true);
          expect(patternAccepts(ctx.setting, item.pattern, e), `${e.id} fits ${item.pattern}`).toBe(true);
          expect(e.primaryTargets.some((t) => item.targets.includes(t)), `${e.id} trains ${item.targets.join('/')}`).toBe(true);
          expect(holdsLoad(catalog.get(r.fromId)!, e, item.role), `${r.fromId} -> ${e.id} keeps the load`).toBe(true);
        }
        // The built day never repeats an exercise and keeps every item.
        const built = buildWorkout({ program: p, slotIndex: s, week: 1, ctx, catalog, historyFor: none, bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] }, minutesCap: null, rotation: rot });
        const ids = built.items.map((i) => i.exerciseId);
        expect(new Set(ids).size, `slot ${s} block ${block} duplicates`).toBe(ids.length);
        const plain = buildWorkout({ program: p, slotIndex: s, week: 1, ctx, catalog, historyFor: none, bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] }, minutesCap: null });
        expect(built.items.length).toBe(plain.items.length);
        for (const it of built.items) if (rot[it.key]) expect(it.rotatedFrom).toBe(catalog.get(rot[it.key]!.fromId)!.name);
      }
    }
  });

  it('rotates beginners half as often', () => {
    const p = plan(3, 'beginner', gym);
    const changed = (block: number, experience?: Experience) => p.slots.some((_, s) => Object.keys(rotationFor({ program: p, startDate: START, block, slotIndex: s, ctx: gym, catalog, historyFor: none, experience })).length > 0);
    expect(changed(2)).toBe(true);
    expect(changed(2, 'beginner')).toBe(false);
    expect(changed(3, 'beginner')).toBe(true);
  });

  it('never makes a lift easier to load', () => {
    const squat = catalog.get('barbell_back_squat')!;
    expect(holdsLoad(squat, catalog.get('goblet_squat')!, 'anchor')).toBe(false);
    expect(holdsLoad(squat, catalog.get('leg_press')!, 'anchor')).toBe(true);
    expect(holdsLoad(catalog.get('barbell_hip_thrust')!, catalog.get('single_leg_glute_bridge')!, 'secondary')).toBe(false);
  });

  it('never rotates bodyweight work to an easier version of itself', () => {
    for (const ctx of [gym, home]) {
      const p = plan(4, 'experienced', ctx);
      for (let block = 2; block <= 8; block++) for (let s = 0; s < p.slots.length; s++) {
        for (const r of Object.values(rotationFor({ program: p, startDate: START, block, slotIndex: s, ctx, catalog, historyFor: none }))) {
          const to = catalog.get(r.exerciseId)!, from = catalog.get(r.fromId)!;
          if (to.load.type === 'bodyweight' || to.load.type === 'band_level') expect(to.familyId, `${from.id} -> ${to.id}`).not.toBe(from.familyId);
        }
      }
    }
  });

  it('never steps back down once a lift has moved to a more loadable variant', () => {
    const p = plan(4, 'experienced', home);
    for (let s = 0; s < p.slots.length; s++) {
      for (const item of p.slots[s]!.items) {
        const seen: string[] = [];
        for (let block = 2; block <= 8; block++) {
          const id = rotationFor({ program: p, startDate: START, block, slotIndex: s, ctx: home, catalog, historyFor: none })[item.key]?.exerciseId;
          if (id) seen.push(catalog.get(id)!.load.type);
        }
        if (seen.includes('external_kg')) expect(seen.slice(seen.indexOf('external_kg')).every((t) => t === 'external_kg' || t === 'machine_kg'), `${item.key}: ${seen.join(',')}`).toBe(true);
      }
    }
  });

  it.each([
    ['gym 4d intermediate', 4, 'intermediate', gym, []],
    ['gym 5d experienced', 5, 'experienced', gym, []],
    ['home 4d intermediate + avoid straining (tester H9)', 4, 'intermediate', home, ['avoid_heavy_straining']],
    ['home 3d experienced', 3, 'experienced', home, []],
  ] as const)('QA round: no step-downs, no two days on the same new exercise, main lifts stay heavy: %s', (_n, days, experience, base, codes) => {
    const ctx = withLimits(base, [...codes] as RestrictionCode[]);
    const p = plan(days, experience, ctx);
    const rank = (id: string) => ({ external_kg: 3, machine_kg: 3, assisted_kg: 2, band_level: 1, bodyweight: 1, none: 0 })[catalog.get(id)!.load.type];
    const prev = new Map<string, string>();
    const pools = programPools(p, ctx, catalog);
    for (let block = 1; block <= 8; block++) {
      const picked = new Map<string, string>();
      for (let s = 0; s < p.slots.length; s++) {
        const rot = rotationFor({ program: p, startDate: START, block, slotIndex: s, ctx, catalog, historyFor: none, experience });
        for (const item of p.slots[s]!.items) {
          const r = rot[item.key];
          const now = r?.exerciseId ?? pools.get(`${s}:${item.key}`)?.[0]?.id ?? null;
          if (r) {
            // A rotated (non-planned) exercise is used by one item only in a block.
            // ...unless the plan itself already repeats that item's exercise on both days.
            const other = picked.get(r.exerciseId);
            if (other) expect(other.split('|')[1], `${r.exerciseId} picked twice in block ${block}`).toBe(r.fromId);
            picked.set(r.exerciseId, `${item.key}|${r.fromId}`);
            const from = catalog.get(r.fromId)!, to = catalog.get(r.exerciseId)!;
            if ((item.role === 'anchor' || item.role === 'primary') && from.roles.includes('anchor')) expect(to.roles, `${from.id} -> ${to.id}`).toContain('anchor');
          }
          const key = `${s}:${item.key}`;
          const before = prev.get(key);
          if (before && now) expect(rank(now), `${key} block ${block}: ${before} -> ${now}`).toBeGreaterThanOrEqual(rank(before));
          if (now) prev.set(key, now);
        }
      }
    }
  });

  it('days that repeat an exercise still rotate, out of step (tester H10 Upper B)', () => {
    const ctx = withLimits(home, ['avoid_heavy_straining']);
    const p = plan(4, 'intermediate', ctx);
    const rotatedSlots = new Set<number>();
    for (const block of [2, 3]) for (let s = 0; s < p.slots.length; s++) {
      const rot = rotationFor({ program: p, startDate: START, block, slotIndex: s, ctx, catalog, historyFor: none, experience: 'intermediate' });
      if (Object.keys(rot).length) rotatedSlots.add(s);
    }
    expect(rotatedSlots.size).toBe(p.slots.length);
  });

  it('leg press never becomes a goblet squat', () => {
    expect(catalog.get('goblet_squat')!.roles).not.toContain('anchor');
    for (let block = 2; block <= 8; block++) for (let s = 0; s < body.slots.length; s++) {
      for (const r of Object.values(at(block, s))) if (r.fromId === 'leg_press' || r.fromId === 'barbell_back_squat') expect(r.exerciseId).not.toBe('goblet_squat');
    }
  });

  it('never picks an exercise the person hid', () => {
    const slotIndex = body.slots.findIndex((_, i) => Object.keys(at(2, i)).length > 0);
    const [key, r] = Object.entries(at(2, slotIndex))[0]!;
    const hidden: PlanningContext = { ...gym, hidden: [{ exerciseId: r.exerciseId, reason: 'dislike', createdAt: '2026-01-01' }] };
    const again = rotationFor({ program: body, startDate: START, block: 2, slotIndex, ctx: hidden, catalog, historyFor: none });
    expect(again[key]?.exerciseId).not.toBe(r.exerciseId);
  });

  it('lists what changed for the block review and for Why, and Why names this block’s exercises', () => {
    const name = (id: string) => catalog.get(id)?.name ?? id;
    const input = { program: body, startDate: START, catalog, historyFor: none };
    expect(blockChanges({ ...input, block: 1, ctx: gym }, name)).toEqual([]);
    const b2 = blockChanges({ ...input, block: 2, ctx: gym }, name);
    expect(b2.length).toBeGreaterThan(0);
    for (const c of b2) expect(c.from).not.toBe(c.to);
    const rb = rotatedBody({ ...input, block: 2, gymCtx: gym, homeCtx: null });
    const rot0 = at(2, 0);
    for (const item of rb.slots[0]!.items) if (rot0[item.key]) expect(item.gymExerciseId).toBe(rot0[item.key]!.exerciseId);
    expect(rotatedBody({ ...input, block: 1, gymCtx: gym, homeCtx: null })).toBe(body);
  });
});
