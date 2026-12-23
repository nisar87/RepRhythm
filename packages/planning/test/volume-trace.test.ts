/// <reference types="node" />
/**
 * Weekly volume must trace to the prescriptions. Regression for the six-day
 * Chest + Shoulders + Arms plan that showed 45 shoulder and 48 arm sets: a
 * press set was counted in full for chest, shoulders and arms at once, and
 * the planner piled extra work on shoulders and biceps.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, type ProgramBody, type Restriction, type Target } from '@reprhythm/contracts';
import {
  MAJOR_MUSCLES, PRIORITY_AREAS, priorityAreas, areaKey, putPriorityFirst, catalogView, composeFromTemplate, explainPlan, isEligible, muscleContribution, slotSeconds, validateProgram, weeklyCoverage,
  type PlanningContext, type PriorityArea,
} from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';
import { doseFloor } from './dose-floor.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
// Only the reviewed starter batches are approved on staging.
const BATCH = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => BATCH.has(e.id)).map(asApproved));

// The staging owner's gym kit and active limit.
const KIT = ['bodyweight', 'floor_mat', 'wall', 'step_or_box', 'flat_bench', 'adjustable_bench', 'mini_loop_band', 'long_loop_band', 'dumbbell', 'kettlebell', 'barbell', 'ez_bar', 'trap_bar', 'weight_plate', 'squat_rack', 'bench_press_station', 'landmine', 'preacher_bench', 'cable_station', 'dual_cable_crossover', 'smith_machine', 'leg_press', 'hack_squat', 'leg_extension', 'lying_leg_curl', 'seated_leg_curl', 'hip_thrust_machine', 'hip_abduction_machine', 'hip_adduction_machine', 'glute_kickback_machine', 'standing_calf_raise_machine', 'seated_calf_raise_machine', 'chest_press_machine', 'incline_chest_press_machine', 'pec_deck', 'shoulder_press_machine', 'lateral_raise_machine', 'lat_pulldown', 'seated_row_machine', 'chest_supported_row_machine', 'assisted_pullup_machine', 'back_extension_bench', 'ab_crunch_machine', 'pullup_bar', 'dip_station', 'medicine_ball', 'stability_ball', 'ab_wheel', 'treadmill', 'stationary_bike', 'rowing_machine', 'elliptical', 'stair_climber'];
const hbp: Restriction = { id: 'r1', code: 'high_blood_pressure', status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-12-01', resolvedOn: null };
const ctx: PlanningContext = { setting: 'gym', inventory: new Set(KIT), restrictions: [hbp], hidden: [] };
// Stored focus as in the profile (an older fourth target is ignored everywhere).
const FOCUS: Target[] = ['chest', 'side_delts', 'biceps', 'lats'];
const focusOf = (f: Target[]) => priorityAreas(f).flatMap((a) => PRIORITY_AREAS[a].targets);
const AREAS: PriorityArea[] = ['chest', 'shoulders', 'arms'];

function build(days: number, mins: number, focus: Target[]) {
  const input = { daysPerWeek: days, experience: 'experienced' as const, primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], gymCtx: ctx, homeCtx: null, catalog, sessionMinutes: mins };
  const plan = composeFromTemplate({ ...input, focusAreas: focus });
  const balanced = composeFromTemplate({ ...input, focusAreas: [] });
  const why = explainPlan({ program: plan, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: 'experienced', focusAreas: focus, daysPerWeek: days, sessionMinutes: mins, venue: 'gym', gymCtx: ctx, homeCtx: null });
  return { plan, balanced, why, pc: weeklyCoverage(plan, catalog, 'gym'), bc: weeklyCoverage(balanced, catalog, 'gym') };
}

/** Independent count from the prescriptions: sets per muscle where the set counts in full, and per area once per set. */
function countFromItems(body: ProgramBody) {
  const muscle: Record<string, number> = {};
  const area: Record<string, number> = {};
  for (const s of body.slots) for (const it of s.items) {
    if (it.role === 'conditioning' || it.role === 'warmup') continue;
    const c = muscleContribution(catalog.get(it.gymExerciseId!)!);
    for (const [t, w] of Object.entries(c)) if (w === 1) muscle[t] = (muscle[t] ?? 0) + it.sets;
    for (const a of Object.keys(PRIORITY_AREAS) as PriorityArea[]) if (PRIORITY_AREAS[a].targets.some((t) => c[t] === 1)) area[a] = (area[a] ?? 0) + it.sets;
  }
  return { muscle, area };
}

describe('set counting', () => {
  it('a press counts in full for its main muscle only; helpers count at half', () => {
    expect(muscleContribution(catalog.get('flat_dumbbell_press')!)).toEqual({ chest: 1, triceps: 0.5, front_delts: 0.5 });
    expect(muscleContribution(catalog.get('seated_dumbbell_shoulder_press')!)).toMatchObject({ front_delts: 1, side_delts: 0.5, triceps: 0.5 });
    expect(muscleContribution(catalog.get('seated_cable_row')!)).toMatchObject({ upper_back: 1, lats: 1, biceps: 0.5, rear_delts: 0.5 });
    expect(muscleContribution(catalog.get('cable_curl')!)).toMatchObject({ biceps: 1 });
    expect(muscleContribution(catalog.get('dumbbell_reverse_lunge')!)).toMatchObject({ glutes: 1, quads: 1, hamstrings: 0.5 });
  });
  it('no set counts in full for two of chest, shoulders and arms', () => {
    // Exercises tagged with two movements (close-grip push-up: press + triceps) train both on purpose.
    expect(muscleContribution(catalog.get('close_grip_push_up')!)).toMatchObject({ chest: 1, triceps: 1, front_delts: 0.5 });
    for (const e of catalog.all().filter((x) => x.patterns.length === 1)) {
      const c = muscleContribution(e);
      const full = (['chest', 'shoulders', 'arms'] as PriorityArea[]).filter((a) => PRIORITY_AREAS[a].targets.some((t) => c[t] === 1));
      expect(full.length, e.id).toBeLessThanOrEqual(1);
    }
  });
});

const CASES = [
  { name: 'six-day owner profile, 60 min', days: 6, mins: 60 },
  { name: 'four days, 45 min', days: 4, mins: 45 },
  { name: 'three days, 60 min', days: 3, mins: 60 },
];

describe.each(CASES)('Chest + Shoulders + Arms: $name', ({ days, mins }) => {
  const { plan, balanced, why, pc, bc } = build(days, mins, FOCUS);
  const items = countFromItems(plan);
  const base = countFromItems(balanced);

  it('chart = prescriptions, and Arms/Shoulders break down into parts that add up', () => {
    for (const a of AREAS) {
      const row = why.coverage.find((c) => c.key === a)!;
      expect(row.priority).toBe(true);
      expect(row.sets, a).toBe(items.area[a] ?? 0);
      expect(row.balanced, a).toBe(base.area[a] ?? 0);
    }
    for (const [a, parts] of [['arms', ['biceps', 'triceps']], ['shoulders', ['side_delts', 'rear_delts', 'front_delts']]] as const) {
      const row = why.coverage.find((c) => c.key === a)!;
      expect(row.parts, a).toBeDefined();
      for (const p of row.parts!) expect(p.sets, p.key).toBe(items.muscle[p.key] ?? 0);
      expect(row.parts!.reduce((n, p) => n + p.sets, 0)).toBe(row.sets);
      expect(row.parts!.map((p) => p.key).every((k) => (parts as readonly string[]).includes(k))).toBe(true);
    }
    for (const m of MAJOR_MUSCLES.filter((m) => !AREAS.some((a) => PRIORITY_AREAS[a].targets.includes(m)))) {
      expect(why.coverage.find((c) => c.key === m)!.sets, m).toBe(items.muscle[m] ?? 0);
    }
  });

  it('the explanation quotes the chart', () => {
    for (const a of AREAS) {
      const row = why.coverage.find((c) => c.key === a)!;
      const line = why.lines.find((l) => l.kind === 'priority' && l.title === `Priority: ${row.label}`)!;
      expect(line.detail).toContain(`${row.sets} sets a week`);
      if (row.sets !== row.balanced) expect(line.detail).toContain(`instead of ${row.balanced}`);
      for (const p of row.parts ?? []) expect(line.detail.toLowerCase()).toContain(`${p.label.toLowerCase()} ${p.sets}`);
    }
  });

  it('extra work is bounded and shared between the muscles of an area', () => {
    for (const a of AREAS) {
      const added = (pc[areaKey(a)]?.direct ?? 0) - (bc[areaKey(a)]?.direct ?? 0);
      expect(added, a).toBeGreaterThanOrEqual(0);
      expect(added, a).toBeLessThanOrEqual(10);
    }
    if ((pc[areaKey('arms')]?.direct ?? 0) - (bc[areaKey('arms')]?.direct ?? 0) >= 6) {
      expect(pc.biceps!.direct).toBeGreaterThan(bc.biceps!.direct);
      expect(pc.triceps!.direct).toBeGreaterThan(bc.triceps!.direct);
    }
    // No muscle above 24 direct sets a week, or ~26 counting helper work at half
    // (glutes: three lower days of squats, hinges and thrusts plus side-glute work).
    for (const [m, d] of Object.entries(pc)) if (!m.startsWith('area:')) {
      expect(d.direct, m).toBeLessThanOrEqual(24);
      expect(d.direct + d.indirect, m).toBeLessThanOrEqual(26);
    }
  });

  it('keeps the rest of the body, the time limit and the limit on straining', () => {
    for (const m of MAJOR_MUSCLES) {
      expect(pc[m]?.direct ?? 0, `${m} sets`).toBeGreaterThanOrEqual(doseFloor(m, bc[m]?.direct ?? 0, focusOf(FOCUS)));
      expect(pc[m]?.sessions ?? 0, `${m} sessions`).toBeGreaterThanOrEqual(Math.min(2, bc[m]?.sessions ?? 0));
    }
    for (const s of plan.slots) expect(slotSeconds(s, catalog) / 60, s.title).toBeLessThanOrEqual(mins);
    for (const s of plan.slots) for (const it of s.items) {
      expect(BATCH.has(it.gymExerciseId!), it.gymExerciseId!).toBe(true);
      expect(isEligible(catalog.get(it.gymExerciseId!)!, ctx), it.gymExerciseId!).toBe(true);
    }
    const v = validateProgram(plan, { catalog, gymCtx: ctx, homeCtx: null, sessionMinutes: mins });
    expect(v.ok ? [] : v.issues.map((i) => i.code)).toEqual([]);
  });
});

describe('six-day owner profile: exact weekly numbers', () => {
  const { why } = build(6, 60, FOCUS);
  const row = (k: string) => why.coverage.find((c) => c.key === k)!;
  it('matches the audited plan', () => {
    expect([row('chest').sets, row('chest').balanced]).toEqual([22, 17]);
    // D-48: lateral raises keep three sessions, so a balanced week already has 9 side-delt sets.
    expect([row('shoulders').sets, row('shoulders').balanced]).toEqual([29, 20]);
    expect(row('shoulders').parts).toEqual([
      { key: 'side_delts', label: 'Side delts', sets: 12, balanced: 9 },
      { key: 'rear_delts', label: 'Rear delts', sets: 11, balanced: 5 },
      { key: 'front_delts', label: 'Front delts', sets: 6, balanced: 6 },
    ]);
    expect([row('arms').sets, row('arms').balanced]).toEqual([18, 12]);
    expect(row('arms').parts).toEqual([
      { key: 'biceps', label: 'Biceps', sets: 9, balanced: 6 },
      { key: 'triceps', label: 'Triceps', sets: 9, balanced: 6 },
    ]);
  });
});

describe('short sessions keep balanced coverage and say which priority missed out', () => {
  it('4 days × 45 min: all three priorities get more than a balanced week (D-41)', () => {
    const { why, pc, bc } = build(4, 45, FOCUS);
    // Every priority still gets more than a balanced week; when 45 minutes cannot hold all of it, Why names the one that missed out.
    for (const c of why.coverage.filter((x) => x.priority)) expect(c.sets, c.key).toBeGreaterThan(c.balanced);
    for (const l of why.lines.filter((x) => x.kind === 'room')) expect(l.title).toMatch(/^No time for more (Chest|Shoulders|Arms)$/);
    // A put-first choice is offered only when a priority missed out.
    if (!why.lines.some((l) => l.kind === 'room')) expect(why.firstChoices).toEqual([]);
    for (const m of MAJOR_MUSCLES) expect(pc[m]?.direct ?? 0, m).toBeGreaterThanOrEqual(doseFloor(m, bc[m]?.direct ?? 0, focusOf(FOCUS)));
    // Each lower day keeps a main lift even though the limit blocks every barbell and machine squat.
    const lower = build(4, 45, FOCUS).plan.slots.filter((s) => s.slotCode.startsWith('LOWER'));
    for (const s of lower) expect(s.items.find((i) => i.role === 'anchor'), s.slotCode).toBeTruthy();
  });
  it('putting Shoulders first moves the extra room from Chest to Shoulders', () => {
    const order = putPriorityFirst(FOCUS, 'shoulders');
    expect(order).toEqual(['side_delts', 'chest', 'biceps', 'lats']);
    const a = build(3, 45, FOCUS);
    const b = build(3, 45, order);
    expect(b.why.coverage.filter((c) => c.priority).map((c) => c.key)).toEqual(['shoulders', 'chest', 'arms']);
    // Shoulders first never gets less room, and Chest never gets more (both may already be fully served).
    expect(b.pc[areaKey('shoulders')]!.direct).toBeGreaterThanOrEqual(a.pc[areaKey('shoulders')]!.direct);
    expect(b.pc[areaKey('chest')]!.direct).toBeLessThanOrEqual(a.pc[areaKey('chest')]!.direct);
    for (const m of MAJOR_MUSCLES) expect(b.pc[m]?.direct ?? 0, m).toBeGreaterThanOrEqual(doseFloor(m, b.bc[m]?.direct ?? 0, focusOf(order)));
  });
  it('a single time-limited priority is named without a put-first choice', () => {
    const { why } = build(4, 45, ['side_delts']);
    const shoulders = why.coverage.find((c) => c.key === 'shoulders')!;
    if (shoulders.timeLimited) {
      expect(why.lines.find((l) => l.kind === 'room')!.title).toBe('No time for more Shoulders');
      expect(why.firstChoices).toEqual([]);
    }
  });
  it('six days × 60 min: nothing is time-limited; indirect work is a separate estimate', () => {
    const { why } = build(6, 60, FOCUS);
    expect(why.lines.some((l) => l.kind === 'room')).toBe(false);
    expect(why.firstChoices).toEqual([]);
    const arms = why.lines.find((l) => l.title === 'Priority: Arms')!.detail;
    expect(arms).toBe('18 sets a week instead of 12 (+50%), spread over 4 sessions. Biceps 9, triceps 9. +22 estimated indirect sets.');
  });
});
