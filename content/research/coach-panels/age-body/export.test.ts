/// <reference types="node" />
import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, type Experience, type Goal, type RestrictionCode, type Target } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, resolveItemExercise, rirFloor, type PlanningContext } from '../src/index.js';
import { approvedIds, asApproved } from './approved.js';
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const B = approvedIds();
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => B.has(e.id)).map(asApproved));
const GYM = ['bodyweight', 'floor_mat', 'flat_bench', 'adjustable_bench', 'dumbbell', 'barbell', 'squat_rack', 'cable_station', 'lat_pulldown', 'leg_press', 'lying_leg_curl', 'leg_extension', 'chest_press_machine', 'shoulder_press_machine', 'seated_row_machine', 'pullup_bar', 'dip_station'];
const KITS: Record<string, string[]> = {
  'full gym': [...FULL_GYM_PRESET, 'bodyweight', 'floor_mat'],
  'home: dumbbells, chair, mat': ['bodyweight', 'floor_mat', 'wall', 'chair', 'dumbbell'],
  'home: bodyweight only, chair, wall, mat': ['bodyweight', 'floor_mat', 'wall', 'chair'],
  'home: mini bands and long bands with door anchor, mat': ['bodyweight', 'floor_mat', 'wall', 'mini_loop_band', 'long_loop_band', 'door_anchor'],
  'home: dumbbells, adjustable bench, pull-up bar': ['bodyweight', 'floor_mat', 'wall', 'dumbbell', 'adjustable_bench', 'flat_bench', 'pullup_bar'],
  'home: dumbbells, flat bench': ['bodyweight', 'floor_mat', 'wall', 'dumbbell', 'flat_bench'],
  'home: long bands with door anchor, chair': ['bodyweight', 'wall', 'chair', 'long_loop_band', 'door_anchor'],
};
const FOCUS: Record<string, Target> = { chest: 'chest', side_delts: 'side_delts', glutes: 'glutes', back: 'lats', biceps: 'biceps', hamstrings: 'hamstrings', shoulders: 'side_delts' } as never;
const SUPPORTED: RestrictionCode[] = ['avoid_heavy_straining', 'no_floor_work'];
it('export app plans', () => {
  const D = '/tmp/claude-0/s/612756242468/scratchpad/age/';
  const profiles = JSON.parse(readFileSync(D + 'profiles.json', 'utf8')) as any[];
  const out: Record<string, unknown> = {};
  for (const p of profiles) {
    const setting = p.setting === 'full gym' ? 'gym' : 'home';
    const codes = (p.limits as string[]).filter((l) => SUPPORTED.includes(l as RestrictionCode)) as RestrictionCode[];
    const ctx: PlanningContext = { setting, inventory: new Set(KITS[p.setting]!), restrictions: codes.map((code) => ({ id: `r-${code}`, code, status: 'active' as const, duration: 'ongoing' as const, note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-01-01', resolvedOn: null })), hidden: [] };
    const goal = (p.goal === 'general_fitness' ? 'maintenance' : p.goal) as Goal;
    const body = composeFromTemplate({ daysPerWeek: p.days, experience: p.experience as Experience, primaryGoal: goal, goals: [goal], focusAreas: (p.focus as string[]).map((f) => FOCUS[f]!), gymCtx: setting === 'gym' ? ctx : null, homeCtx: setting === 'home' ? ctx : null, catalog, sessionMinutes: p.minutes, ageYears: p.age, bmi: p.heightCm ? p.weightKg / (p.heightCm / 100) ** 2 : null });
    let cardio = 0;
    const sessions = body.slots.map((s) => ({ title: s.title, exercises: s.items.flatMap((i) => {
      if (i.role === 'conditioning' || i.role === 'warmup') { if (i.role === 'conditioning') cardio += Math.round((i.durationSeconds ?? 0) / 60); return []; }
      const e = resolveItemExercise(i, { ctx, catalog }).exercise;
      return [{ name: e?.name ?? '(none)', pattern: i.pattern, role: i.role, primary: e?.primaryTargets ?? i.targets, secondary: e?.secondaryTargets ?? [], sets: i.sets, repsMin: i.repsMin, repsMax: i.repsMax, rir: i.rirTarget === null ? null : Math.max(rirFloor(ctx.restrictions), i.rirTarget), restSeconds: i.restSeconds }];
    }), omitted: (s as any).omitted?.map((o: any) => o.pattern) ?? [] }));
    out[p.id] = { split: body.slots.map((s) => s.title).join(' / '), cardioMinutesPerWeek: cardio, sessions };
  }
  writeFileSync(D + 'app.json', JSON.stringify(out, null, 1));
});
