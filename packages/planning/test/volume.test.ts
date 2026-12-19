/// <reference types="node" />
/**
 * Template dose check against published guidance (ACSM 2026 resistance-training
 * position stand: train each major muscle at least twice a week; about 10 weekly
 * sets per muscle for hypertrophy). Uses the real starter catalog.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, GENERIC_WARMUP_SECONDS, itemSeconds, validateProgram, type PlanningContext } from '../src/index.js';
import { asApproved } from './approved.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => asApproved(Exercise.parse(x)));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);

function weekly(setting: 'gym' | 'home', days: number) {
  const ctx: PlanningContext = { setting, inventory: new Set(setting === 'gym' ? FULL_GYM_PRESET : [...HOME_BANDS_PRESET, 'long_loop_band']), restrictions: [], hidden: [] };
  const body = composeFromTemplate({ daysPerWeek: days, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: setting === 'gym' ? ctx : null, homeCtx: setting === 'home' ? ctx : null, catalog });
  const check = validateProgram(body, { catalog, gymCtx: setting === 'gym' ? ctx : null, homeCtx: setting === 'home' ? ctx : null, sessionMinutes: 60 });
  const sets: Record<string, number> = {};
  const freq: Record<string, number> = {};
  const minutes: number[] = [];
  for (const slot of body.slots) {
    const hit = new Set<string>();
    let secs = GENERIC_WARMUP_SECONDS;
    for (const it of slot.items) {
      const e = catalog.get((setting === 'gym' ? it.gymExerciseId : it.homeExerciseId)!)!;
      secs += itemSeconds(e, it);
      for (const t of e.primaryTargets) { sets[t] = (sets[t] ?? 0) + it.sets; hit.add(t); }
      for (const t of e.secondaryTargets) sets[t] = (sets[t] ?? 0) + it.sets / 2;
    }
    for (const t of hit) freq[t] = (freq[t] ?? 0) + 1;
    minutes.push(secs / 60);
  }
  return { sets, freq, minutes, slots: body.slots.length, issues: check.ok ? [] : check.issues.map((i) => `${i.code} ${i.message}`) };
}

describe('weekly dose of the templates', () => {
  it.each([4, 5, 6])('gym %i days: major muscles ≥2×/week and ≥9 sets', (days) => {
    const w = weekly('gym', days);
    expect(w.issues).toEqual([]);
    for (const m of ['chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts', 'triceps', 'biceps']) {
      expect(w.freq[m] ?? 0, `${m} frequency`).toBeGreaterThanOrEqual(2);
      expect(w.sets[m] ?? 0, `${m} sets`).toBeGreaterThanOrEqual(9);
    }
  });
  it.each([3, 4, 5, 6])('home %i days keeps every session and trains the big groups', (days) => {
    const w = weekly('home', days);
    expect(w.issues).toEqual([]);
    expect(w.slots).toBe(days >= 5 ? days : Math.min(days, 4));
    for (const m of ['chest', 'upper_back', 'quads', 'glutes']) expect(w.sets[m] ?? 0, `${m} sets`).toBeGreaterThanOrEqual(7);
  });
  it.each([3, 4, 6])('gym %i days: sessions fit in an hour', (days) => {
    for (const m of weekly('gym', days).minutes) expect(m).toBeLessThanOrEqual(60);
  });
});
