/** Weekly sets per muscle and sessions per muscle for every template, gym and home. */
import { readFileSync } from 'node:fs';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, type PlanningContext } from '../src/index.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const MAJOR = ['chest', 'lats', 'upper_back', 'quads', 'hamstrings', 'glutes', 'side_delts', 'triceps', 'biceps'];
for (const setting of ['gym', 'home'] as const) {
  for (const days of [2, 3, 4, 5, 6]) {
    const ctx: PlanningContext = { setting, inventory: new Set(setting === 'gym' ? FULL_GYM_PRESET : [...HOME_BANDS_PRESET, 'long_loop_band']), restrictions: [], hidden: [], allowUnreviewed: true };
    const body = composeFromTemplate({ daysPerWeek: days, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: setting === 'gym' ? ctx : null, homeCtx: setting === 'home' ? ctx : null, catalog });
    const sets: Record<string, number> = {};
    const freq: Record<string, number> = {};
    for (const slot of body.slots) {
      const hit = new Set<string>();
      for (const it of slot.items) {
        const id = setting === 'gym' ? it.gymExerciseId : it.homeExerciseId;
        if (!id) continue;
        const e = catalog.get(id)!;
        for (const t of e.primaryTargets) { sets[t] = (sets[t] ?? 0) + it.sets; hit.add(t); }
        for (const t of e.secondaryTargets) sets[t] = (sets[t] ?? 0) + it.sets * 0.5;
      }
      for (const t of hit) freq[t] = (freq[t] ?? 0) + 1;
    }
    console.log(`${setting} ${days}d (${body.slots.length} slots): ` + MAJOR.map((m) => `${m} ${sets[m] ?? 0}/${freq[m] ?? 0}x`).join('  '));
  }
}

// Session length per slot (gym, 4 and 6 days) at the default prescriptions.
import { itemSeconds, GENERIC_WARMUP_SECONDS } from '../src/index.js';
for (const days of [3, 4, 6]) {
  const ctx: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [], allowUnreviewed: true };
  const body = composeFromTemplate({ daysPerWeek: days, experience: 'experienced', primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: [], gymCtx: ctx, homeCtx: null, catalog });
  console.log(`gym ${days}d minutes: ` + body.slots.map((s) => `${s.title} ${Math.round((GENERIC_WARMUP_SECONDS + s.items.reduce((n, it) => n + itemSeconds(catalog.get(it.gymExerciseId!)!, it), 0)) / 60)}`).join(', '));
}
