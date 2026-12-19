/**
 * Trace weekly sets to the prescriptions behind them, and compare a priority
 * plan with the matched balanced plan (same days, minutes, experience, kit,
 * limits and catalog).
 *
 *   pnpm --filter @reprhythm/planning exec tsx scripts/trace-volume.ts
 *
 * Env: DAYS (6) MINS (60) EXP (experienced) FOCUS (chest,side_delts,biceps)
 *      VENUE (gym) EQUIP (json file with {items}) RESTRICT (codes, comma)
 *      APPROVED (file with approved ids, one per line; default: all)
 *      PROGRAM (json file with a stored program body: traced instead of composing)
 *      MUSCLES (side_delts,rear_delts,front_delts,biceps,triceps)
 */
import { readFileSync } from 'node:fs';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type ProgramBody, type Restriction, type Target } from '@reprhythm/contracts';
import { catalogView, composeFromTemplate, explainPlan, muscleContribution, slotSeconds, type PlanningContext } from '../src/index.js';

const env = process.env;
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const approved = env.APPROVED ? new Set(readFileSync(env.APPROVED, 'utf8').split('\n').filter(Boolean)) : null;
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => !approved || approved.has(e.id)).map((e) => ({ ...e, review: { ...e.review, status: 'approved' as const } })));
const venue = (env.VENUE ?? 'gym') as 'gym' | 'home';
const items = env.EQUIP ? (JSON.parse(readFileSync(env.EQUIP, 'utf8')) as { items: string[] }).items : venue === 'gym' ? FULL_GYM_PRESET : HOME_BANDS_PRESET;
const restrictions: Restriction[] = (env.RESTRICT ?? '').split(',').filter(Boolean).map((code, i) => ({ id: `r${i}`, code: code as Restriction['code'], status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-01-01', resolvedOn: null }));
const ctx: PlanningContext = { setting: venue, inventory: new Set(['bodyweight', ...items]), restrictions, hidden: [] };
const focus = (env.FOCUS ?? 'chest,side_delts,biceps').split(',').filter(Boolean) as Target[];
const input = { daysPerWeek: Number(env.DAYS ?? 6), experience: (env.EXP ?? 'experienced') as 'experienced', primaryGoal: 'muscle_gain' as const, goals: ['muscle_gain' as const], gymCtx: venue === 'gym' ? ctx : null, homeCtx: venue === 'home' ? ctx : null, catalog, sessionMinutes: Number(env.MINS ?? 60) };
const plan: ProgramBody = env.PROGRAM ? JSON.parse(readFileSync(env.PROGRAM, 'utf8')) : composeFromTemplate({ ...input, focusAreas: focus });
const balanced = composeFromTemplate({ ...input, focusAreas: [] });
const MUSCLES = (env.MUSCLES ?? 'side_delts,rear_delts,front_delts,biceps,triceps').split(',') as Target[];
const idOf = (i: ProgramBody['slots'][number]['items'][number]) => (venue === 'gym' ? i.gymExerciseId ?? i.homeExerciseId : i.homeExerciseId ?? i.gymExerciseId)!;

function trace(body: ProgramBody, name: string) {
  console.log(`\n### ${name}`);
  const tot: Record<string, { direct: number; indirect: number; raw: number }> = {};
  for (const s of body.slots) {
    console.log(`\n${s.title} — ${Math.round(slotSeconds(s, catalog) / 60)} min, ${s.items.reduce((n, i) => n + i.sets, 0)} sets`);
    for (const it of s.items) {
      const e = catalog.get(idOf(it))!;
      const c = muscleContribution(e);
      const parts = MUSCLES.filter((m) => c[m] || e.primaryTargets.includes(m) || e.secondaryTargets.includes(m)).map((m) => {
        const t = (tot[m] ??= { direct: 0, indirect: 0, raw: 0 });
        const w = c[m] ?? 0;
        if (w === 1) t.direct += it.sets; else t.indirect += it.sets * w;
        if (e.primaryTargets.includes(m)) t.raw += it.sets;
        return `${m} ${w === 1 ? 'direct' : `×${w}`}`;
      });
      console.log(`  ${idOf(it).padEnd(34)} ${it.sets} sets  ${e.patterns[0]!.padEnd(18)} ${parts.join(', ')}`);
    }
  }
  console.log('\nweekly per muscle (direct + indirect = counted | old rule: every primary tag a full set)');
  for (const m of MUSCLES) { const t = tot[m] ?? { direct: 0, indirect: 0, raw: 0 }; console.log(`  ${m.padEnd(12)} ${t.direct} + ${t.indirect} = ${t.direct + t.indirect} | old ${t.raw}`); }
  return tot;
}
trace(plan, env.PROGRAM ? `stored plan (${env.PROGRAM})` : `priority plan (${focus.join(', ')})`);
trace(balanced, 'matched balanced plan');

// Exercise-level diff: what the priority setting added, removed or moved.
const count = (b: ProgramBody) => { const m = new Map<string, number>(); for (const s of b.slots) for (const i of s.items) m.set(`${s.title}: ${idOf(i)}`, (m.get(`${s.title}: ${idOf(i)}`) ?? 0) + i.sets); return m; };
const a = count(plan), b = count(balanced);
console.log('\n### priority vs balanced (sets)');
for (const k of [...new Set([...a.keys(), ...b.keys()])].sort()) if ((a.get(k) ?? 0) !== (b.get(k) ?? 0)) console.log(`  ${k.padEnd(52)} ${b.get(k) ?? 0} → ${a.get(k) ?? 0}`);
const why = explainPlan({ program: plan, catalog, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', experience: input.experience, focusAreas: focus, daysPerWeek: input.daysPerWeek, sessionMinutes: input.sessionMinutes, venue, gymCtx: input.gymCtx, homeCtx: input.homeCtx });
console.log('\n### Why this plan? chart');
for (const c of why.coverage) console.log(`  ${c.label.padEnd(16)} ${c.sets} vs ${c.balanced}${c.priority ? ' (priority)' : ''}${c.parts ? '  — ' + c.parts.map((p) => `${p.label} ${p.sets} vs ${p.balanced}`).join(', ') : ''}`);
for (const l of why.lines.filter((x) => x.kind === 'priority' || x.kind === 'coverage')) console.log(`  · ${l.title}: ${l.detail}`);
console.log('\nsession minutes:', plan.slots.map((s) => Math.round(slotSeconds(s, catalog) / 60)).join(', '), `(cap ${input.sessionMinutes})`);
