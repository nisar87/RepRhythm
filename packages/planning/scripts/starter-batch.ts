/**
 * The exercises the planner prescribes for a balanced gym week and a beginner
 * home week with mini loop bands (plus, with PRIORITIES=1, every priority
 * choice), so a small reviewed batch can be approved first. With APPROVED=<file
 * of ids> it re-plans with only those approved and reports what is missing.
 * Run: pnpm --filter @reprhythm/planning exec tsx scripts/starter-batch.ts
 */
import { readFileSync } from 'node:fs';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Experience } from '@reprhythm/contracts';
import { AREA_TARGET, MAJOR_MUSCLES, PRIORITY_AREAS, areaKey, catalogView, composeFromTemplate, findSubstitutes, validateProgram, weeklyCoverage, type PlanningContext, type PriorityArea } from '../src/index.js';

const approvedOnly = process.env.APPROVED ? new Set(readFileSync(process.env.APPROVED, 'utf8').split(/\s+/).filter(Boolean)) : null;
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => {
  const e = Exercise.parse(x);
  return { ...e, review: { ...e.review, status: !approvedOnly || approvedOnly.has(e.id) ? ('approved' as const) : ('draft' as const) } };
});
const all = [...load('gym'), ...load('home-bands')];
const catalog = catalogView(all);
const full = catalogView(all.map((e) => ({ ...e, review: { ...e.review, status: 'approved' as const } })));
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };
const focusSets: PriorityArea[][] = [[], ...(process.env.PRIORITIES ? [...(Object.keys(PRIORITY_AREAS) as PriorityArea[]).map((a) => [a]), ['glutes', 'legs', 'hamstrings'] as PriorityArea[]] : [])];
const used = new Map<string, Set<string>>();
const issues: string[] = [];
const suggest = new Set<string>();
const note = (id: string, why: string) => { if (!used.has(id)) used.set(id, new Set()); used.get(id)!.add(why); };
for (const [venue, ctx, exps] of [['gym', gym, ['beginner', 'intermediate', 'experienced']], ['home', home, ['beginner']]] as const) {
  for (const days of [2, 3, 4, 5, 6]) for (const mins of [45, 60, 75, 90]) for (const exp of exps as readonly Experience[]) for (const focus of focusSets) {
    const mk = (cat: typeof catalog, f: PriorityArea[]) => composeFromTemplate({ daysPerWeek: days, experience: exp, primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: f.map((a) => AREA_TARGET[a]), gymCtx: venue === 'gym' ? ctx : null, homeCtx: venue === 'home' ? ctx : null, catalog: cat, sessionMinutes: mins });
    const p = mk(catalog, focus);
    const tag = `${venue} ${days}d ${mins}m ${exp}${focus.length ? ' ' + focus.join('+') : ''}`;
    for (const s of p.slots) for (const it of s.items) {
      const id = venue === 'gym' ? it.gymExerciseId : it.homeExerciseId;
      if (id) note(id, `${venue}${focus.length ? ' priority' : ''}`);
    }
    if (!approvedOnly) continue;
    // Compare with the plan the full catalog would give: same coverage?
    const ref = weeklyCoverage(mk(full, focus), full, venue);
    const got = weeklyCoverage(p, catalog, venue);
    for (const m of MAJOR_MUSCLES) if ((got[m]?.sessions ?? 0) < (ref[m]?.sessions ?? 0) || (got[m]?.direct ?? 0) < (ref[m]?.direct ?? 0)) issues.push(`${tag}: ${m} ${got[m]?.direct ?? 0}x${got[m]?.sessions ?? 0} vs ${ref[m]?.direct ?? 0}x${ref[m]?.sessions ?? 0}`);
    for (const a of focus) if ((got[areaKey(a)]?.direct ?? 0) < (ref[areaKey(a)]?.direct ?? 0)) issues.push(`${tag}: priority ${a} ${got[areaKey(a)]?.direct ?? 0} vs ${ref[areaKey(a)]?.direct ?? 0}`);
    const v = validateProgram(p, { catalog, gymCtx: venue === 'gym' ? ctx : null, homeCtx: venue === 'home' ? ctx : null, sessionMinutes: mins });
    if (!v.ok) issues.push(`${tag}: invalid ${v.issues.map((i) => i.code).join(',')}`);
    // Every item has at least one approved swap.
    for (const s of p.slots) for (const it of s.items) {
      const id = (venue === 'gym' ? it.gymExerciseId : it.homeExerciseId)!;
      const from = catalog.get(id);
      const exclude = new Set(s.items.map((x) => (venue === 'gym' ? x.gymExerciseId : x.homeExerciseId)!));
      if (from && findSubstitutes({ from, role: it.role, ctx: { ...ctx, exclude }, catalog, limit: 1 }).length === 0) {
        const best = findSubstitutes({ from, role: it.role, ctx: { ...ctx, exclude }, catalog: full, limit: 1 })[0];
        issues.push(`${tag}: no swap for ${id}${best ? ` (add ${best.id})` : ' (none in catalog)'}`);
        if (best) suggest.add(best.id);
      }
    }
  }
}
if (approvedOnly) {
  const uniq = [...new Set(issues)];
  if (process.env.SUGGEST) { console.log([...suggest].join('\n')); process.exit(0); }
  console.log(uniq.length ? uniq.slice(0, Number(process.env.LIMIT ?? 60)).join('\n') + `\n(${uniq.length} issues)` : 'no issues');
} else {
  for (const [id, why] of [...used].sort()) console.log(id, [...why].join(','));
  console.error(`${used.size} exercises`);
}
