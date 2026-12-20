import { describe, expect, it } from 'vitest';
import { FULL_GYM_PRESET, HOME_BANDS_PRESET, type Restriction, type SetLog } from '@reprhythm/contracts';
import {
  addDays, buildWorkout, catalogView, composeFromTemplate, findSubstitutes, greeting, isoWeekday,
  localDateInZone, resolveDay, suggestNext, validateProgram, type PlanningContext,
} from '../src/index.js';
import { CATALOG } from './fixtures.js';

const catalog = catalogView(CATALOG);
const gymCtx: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const homeCtx: PlanningContext = { setting: 'home', inventory: new Set(HOME_BANDS_PRESET), restrictions: [], hidden: [] };
const straining: Restriction = { id: 'r1', code: 'avoid_heavy_straining', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };

function program(days = 4) {
  return composeFromTemplate({ daysPerWeek: days, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx, homeCtx, catalog });
}

describe('dates and greeting', () => {
  it('resolves local dates across zones and midnight', () => {
    const instant = new Date('2026-12-19T20:30:00Z');
    expect(localDateInZone(instant, 'Asia/Karachi')).toBe('2026-12-20'); // UTC+5 → 01:30 next day
    expect(localDateInZone(instant, 'America/Los_Angeles')).toBe('2026-12-19');
  });
  it('handles DST boundaries with calendar arithmetic', () => {
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08');
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09');
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01');
    expect(isoWeekday('2026-12-21')).toBe(0); // Monday
  });
  it('greets by local time', () => {
    expect(greeting('Nisar', 7)).toBe('Good morning, Nisar');
    expect(greeting('Nisar', 14)).toBe('Good afternoon, Nisar');
    expect(greeting('Nisar', 19)).toBe('Good evening, Nisar');
    expect(greeting('Nisar', 23)).toBe('Good evening, Nisar');
    expect(greeting('Nisar', 2)).toBe('Good evening, Nisar');
    expect(greeting('Nisar', 4)).toBe('Good morning, Nisar');
  });
});

describe('templates and validation', () => {
  it('composes a valid gym+home program', () => {
    const body = program(4);
    expect(body.slots.map((s) => s.slotCode)).toEqual(['UPPER_A', 'LOWER_A', 'UPPER_B', 'LOWER_B']);
    const r = validateProgram(body, { catalog, gymCtx, homeCtx, sessionMinutes: 75 });
    expect(r.ok, JSON.stringify(!r.ok && r.issues)).toBe(true);
  });
  it('never picks an exercise blocked by the straining restriction', () => {
    const ctx = { ...gymCtx, restrictions: [straining] };
    const body = composeFromTemplate({ daysPerWeek: 4, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: ctx, homeCtx: null, catalog });
    const ids = body.slots.flatMap((s) => s.items.map((i) => i.gymExerciseId));
    expect(ids).not.toContain('barbell_back_squat');
    expect(ids).toContain('leg_press');
  });
  it('rejects fabricated ids, unpublished variants and restriction conflicts', () => {
    const body = structuredClone(program(4));
    body.slots[1]!.items[0]!.gymExerciseId = 'made_up_exercise';
    let r = validateProgram(body, { catalog, gymCtx, homeCtx, sessionMinutes: 75 });
    expect(r.ok).toBe(false);
    body.slots[1]!.items[0]!.gymExerciseId = 'unapproved_squat';
    r = validateProgram(body, { catalog, gymCtx, homeCtx, sessionMinutes: 75 });
    expect(!r.ok && r.issues.some((i) => i.code === 'unpublished')).toBe(true);
    body.slots[1]!.items[0]!.gymExerciseId = 'barbell_back_squat';
    r = validateProgram(body, { catalog, gymCtx: { ...gymCtx, restrictions: [straining] }, homeCtx, sessionMinutes: 75 });
    expect(!r.ok && r.issues.some((i) => i.code === 'restriction_blocked')).toBe(true);
  });
});

describe('scheduler', () => {
  const prog = { startDate: '2026-12-14', slotCount: 4, blockWeeks: 5 };
  const weekdays = [0, 2, 4, 5]; // Mon Wed Fri Sat
  it('advances slots only on credited work and never doubles up', () => {
    const hist = [
      { localDate: '2026-12-14', slotIndex: 0, status: 'completed' as const },
      { localDate: '2026-12-16', slotIndex: 1, status: 'skipped' as const },
    ];
    const fri = resolveDay(prog, weekdays, hist, '2026-12-18');
    expect(fri.kind).toBe('training');
    expect(fri.slotIndex).toBe(1); // skipped slot moves forward
    const sun = resolveDay(prog, weekdays, hist, '2026-12-20');
    expect(sun.kind).toBe('rest');
  });
  it('offers a correction for the latest unlogged training day, not a miss', () => {
    const hist = [{ localDate: '2026-12-14', slotIndex: 0, status: 'completed' as const }];
    const r = resolveDay(prog, weekdays, hist, '2026-12-19'); // Sat
    expect(r.reconciliationDate).toBe('2026-12-18');
    expect(r.slotIndex).toBe(1);
  });
});

describe('session builder', () => {
  const body = program(4);
  const base = { program: body, week: 1, catalog, historyFor: () => [], bandLevels: { mini: ['light', 'medium', 'heavy'], long: [] }, minutesCap: null };
  it('switching to home swaps to compatible home items', () => {
    const lower = buildWorkout({ ...base, slotIndex: 3, ctx: homeCtx });
    const ids = lower.items.map((i) => i.exerciseId);
    expect(ids).toContain('mini_band_glute_bridge');
    for (const i of lower.items) expect(CATALOG.find((c) => c.id === i.exerciseId)!.settings).toContain('home');
  });
  it('shortening keeps anchors and drops lower-priority work', () => {
    const full = buildWorkout({ ...base, slotIndex: 0, ctx: gymCtx });
    const short = buildWorkout({ ...base, slotIndex: 0, ctx: gymCtx, minutesCap: 25 });
    expect(short.estimatedMinutes).toBeLessThan(full.estimatedMinutes);
    expect(short.items.some((i) => i.role === 'anchor')).toBe(true);
    expect(short.dropped.length).toBeGreaterThan(0);
  });
  it('a pain report blocks the whole similarity group', () => {
    const pain: Restriction = { ...straining, id: 'p1', code: 'pain_injury', exerciseId: 'machine_hip_thrust', similarityGroup: 'hip_thrust_bridge' };
    const w = buildWorkout({ ...base, slotIndex: 3, ctx: { ...gymCtx, restrictions: [pain] } });
    const ids = w.items.map((i) => i.exerciseId);
    expect(ids).not.toContain('machine_hip_thrust');
    expect(ids).not.toContain('mini_band_glute_bridge');
    const thrust = CATALOG.find((c) => c.id === 'machine_hip_thrust')!;
    const subs = findSubstitutes({ from: thrust, role: 'anchor', ctx: { ...gymCtx, restrictions: [pain] }, catalog });
    expect(subs.map((s) => s.similarityGroup)).not.toContain('hip_thrust_bridge');
  });
  it('user swap replaces only that item', () => {
    const before = buildWorkout({ ...base, slotIndex: 1, ctx: gymCtx });
    const anchorKey = before.items[0]!.key;
    const after = buildWorkout({ ...base, slotIndex: 1, ctx: gymCtx, swaps: { [anchorKey]: 'hack_squat' } });
    expect(after.items[0]!.exerciseId).toBe('hack_squat');
    expect(after.items.slice(1).map((i) => i.exerciseId)).toEqual(before.items.slice(1).map((i) => i.exerciseId));
  });
});

describe('progression', () => {
  const squat = CATALOG.find((c) => c.id === 'leg_press')!;
  const item = { repsMin: 8, repsMax: 12, durationSeconds: null, progressionRuleId: 'reps_then_load_v1' as const, sets: 3 };
  const set = (reps: number, loadKg: number, i: number): SetLog => ({ id: `s${i}`, itemKey: 'k', exerciseId: 'leg_press', setIndex: i, reps, loadKg, bandLevel: null, durationSeconds: null, rir: null, loggedAt: '' });
  it('adds one increment only after the top of the range on every set', () => {
    const top = suggestNext(squat, item, [{ workoutId: 'w', localDate: '2026-12-14', effortFeedback: 'about_right', sets: [set(12, 100, 0), set(12, 100, 1), set(12, 100, 2)] }]);
    expect(top.loadKg).toBe(102.5);
    const notTop = suggestNext(squat, item, [{ workoutId: 'w', localDate: '2026-12-14', effortFeedback: null, sets: [set(12, 100, 0), set(10, 100, 1)] }]);
    expect(notTop.loadKg).toBe(100);
  });
  it('holds after "too hard" and has no evidence without logged sets', () => {
    const hard = suggestNext(squat, item, [{ workoutId: 'w', localDate: '2026-12-14', effortFeedback: 'too_hard', sets: [set(12, 100, 0), set(12, 100, 1), set(12, 100, 2)] }]);
    expect(hard.loadKg).toBe(100);
    expect(suggestNext(squat, item, []).loadKg).toBeNull();
  });
  it('after a break: no increase from 3 weeks, about 10% lighter from 8 weeks (D-25)', () => {
    const top = [{ workoutId: 'w', localDate: '2026-10-01', effortFeedback: 'about_right' as const, sets: [set(12, 100, 0), set(12, 100, 1), set(12, 100, 2)] }];
    expect(suggestNext(squat, item, top, [], '2026-10-15').loadKg).toBe(102.5); // 2 weeks: normal progression
    const hold = suggestNext(squat, item, top, [], '2026-10-29'); // 4 weeks
    expect(hold.loadKg).toBe(100);
    expect(hold.notes.join(' ')).toMatch(/First session in 4 weeks/);
    const light = suggestNext(squat, item, top, [], '2026-12-10'); // 10 weeks
    expect(light.loadKg).toBe(90);
    expect(light.notes.join(' ')).toMatch(/about 10% lighter/);
  });
});

describe('program repair', () => {
  it('clears a repeated exercise in one venue and keeps the item for the other', async () => {
    const { repairProgram } = await import('../src/index.js');
    const body = structuredClone(program(4));
    const si = body.slots.findIndex((s) => s.items.filter((i) => i.homeExerciseId).length >= 1 && s.items.length >= 2);
    const slot = body.slots[si]!;
    const k = slot.items.findIndex((i, n) => n > 0 && i.homeExerciseId);
    const target = k > 0 ? k : 1;
    slot.items[target]!.gymExerciseId = slot.items[0]!.gymExerciseId;
    const keepsHome = slot.items[target]!.homeExerciseId;
    const { body: fixed, fixes } = repairProgram(body);
    if (keepsHome) {
      expect(fixes).toBe(1);
      expect(fixed.slots[si]!.items[target]!.gymExerciseId).toBeNull();
      expect(fixed.slots[si]!.items[target]!.homeExerciseId).toBe(keepsHome);
    } else {
      expect(fixed.slots[si]!.items.length).toBe(slot.items.length - 1);
    }
  });
});
