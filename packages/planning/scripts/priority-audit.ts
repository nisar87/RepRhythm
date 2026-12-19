/**
 * Audit priority combinations across schedules, times, venues and levels:
 * every chosen area gets ≥30% more direct weekly sets over ≥2 sessions, every
 * major muscle keeps its sessions and sets, and every session fits the time.
 * Run: pnpm --filter @reprhythm/planning exec tsx scripts/priority-audit.ts [areas,comma,separated]
 */
import { readFileSync } from 'node:fs';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET } from '@reprhythm/contracts';
import { AREA_TARGET, MAJOR_MUSCLES, PRIORITY_AREAS, areaKey, catalogView, composeFromTemplate, slotSeconds, validateProgram, weeklyCoverage, type PlanningContext, type PriorityArea } from '../src/index.js';

const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => {
  const e = Exercise.parse(x);
  return { ...e, review: { ...e.review, status: 'approved' as const } };
});
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const gym: PlanningContext = { setting: 'gym', inventory: new Set(FULL_GYM_PRESET), restrictions: [], hidden: [] };
const home: PlanningContext = { setting: 'home', inventory: new Set(['bodyweight', ...HOME_BANDS_PRESET]), restrictions: [], hidden: [] };
const all = Object.keys(PRIORITY_AREAS) as PriorityArea[];
const size = Number(process.env.SIZE ?? 3);
const combos: PriorityArea[][] = process.argv[2] ? [process.argv[2].split(',') as PriorityArea[]] : (() => {
  const out: PriorityArea[][] = [];
  const rec = (start: number, cur: PriorityArea[]) => { if (cur.length === size) { out.push(cur); return; } for (let i = start; i < all.length; i++) rec(i + 1, [...cur, all[i]!]); };
  rec(0, []);
  return out;
})();
const fails: Record<string, number> = {};
let runs = 0;
const note = (k: string) => { fails[k] = (fails[k] ?? 0) + 1; };
const examples: string[] = [];
for (const venue of ((process.env.VENUE ?? 'gym,home').split(',') as ('gym' | 'home')[])) for (const days of (process.env.DAYS ?? '2,3,4,5,6').split(',').map(Number)) for (const mins of (process.env.MINS ?? '30,45,60,75,90').split(',').map(Number)) for (const exp of ['beginner', 'intermediate', 'experienced'] as const) {
  const ctx = venue === 'gym' ? gym : home;
  const mk = (focus: PriorityArea[]) => composeFromTemplate({ daysPerWeek: days, experience: exp, primaryGoal: 'muscle_gain', goals: ['muscle_gain'], focusAreas: focus.map((a) => AREA_TARGET[a]), gymCtx: venue === 'gym' ? ctx : null, homeCtx: venue === 'home' ? ctx : null, catalog, sessionMinutes: mins });
  const bal = mk([]); const bc = weeklyCoverage(bal, catalog, venue);
  for (const combo of combos) {
    runs++;
    const p = mk(combo); const pc = weeklyCoverage(p, catalog, venue);
    const tag = `${venue} ${days}d ${mins}m ${exp} ${combo.join('+')}`;
    for (const a of combo) {
      const b = bc[areaKey(a)]?.direct ?? 0; const n = pc[areaKey(a)]?.direct ?? 0;
      if (n <= b) { note(`priority not raised ${a}`); if (process.env.SHOW === 'flat' && examples.length < 40) examples.push(`${tag}: ${a} ${n} vs ${b}`); }
      if (b > 0 && n < b * 1.3) { note(`priority<+30% ${a}`); if (!process.env.SHOW && examples.length < 40) examples.push(`${tag}: ${a} ${n} vs ${b}`); }
      if (days >= 2 && (pc[areaKey(a)]?.sessions ?? 0) < 2 && (bc[areaKey(a)]?.sessions ?? 0) >= 1) note(`priority<2 sessions ${a}`);
    }
    // Dose sanity: no muscle above 24 weekly sets counted fractionally (direct + half of helper
    // work), no area more than its +9 cap, and each muscle of a multi-muscle area gets some of the extra.
    for (const [m, d] of Object.entries(pc)) if (!m.startsWith('area:') && d.direct + d.indirect > 24 && d.direct + d.indirect > (bc[m]?.direct ?? 0) + (bc[m]?.indirect ?? 0)) { note(`over 24 ${m}`); if (process.env.SHOW === 'dose' && examples.length < 40) examples.push(`${tag}: ${m} ${d.direct}+${d.indirect}`); }
    for (const a of combo) {
      const added = (pc[areaKey(a)]?.direct ?? 0) - (bc[areaKey(a)]?.direct ?? 0);
      if (added > 10) { note(`added >10 ${a}`); if (process.env.SHOW === 'dose' && examples.length < 40) examples.push(`${tag}: ${a} +${added}`); }
      const muscles = [...new Set(PRIORITY_AREAS[a].addons.map((x) => x.targets[0]!))];
      if (muscles.length > 1 && added >= 6 && muscles.some((m) => (pc[m]?.direct ?? 0) <= (bc[m]?.direct ?? 0) && PRIORITY_AREAS[a].addons.some((x) => x.targets[0] === m && (venue === 'gym' ? x.gym : x.home).some((id) => catalog.get(id))))) { note(`lopsided ${a}`); if (process.env.SHOW === 'lopsided' && examples.length < 40) examples.push(`${tag}: ${a} ${muscles.map((m) => `${m} ${pc[m]?.direct ?? 0}/${bc[m]?.direct ?? 0}`).join(' ')}`); }
    }
    for (const m of MAJOR_MUSCLES) {
      if ((pc[m]?.sessions ?? 0) < Math.min(2, bc[m]?.sessions ?? 0)) { note(`sessions ${m}`); if ((!process.env.SHOW || process.env.SHOW === 'major') && examples.length < 40) examples.push(`${tag}: ${m} sessions ${pc[m]?.sessions ?? 0} vs ${bc[m]?.sessions}`); }
      if ((pc[m]?.direct ?? 0) < (bc[m]?.direct ?? 0)) { note(`sets ${m}`); if ((!process.env.SHOW || process.env.SHOW === 'major') && examples.length < 40) examples.push(`${tag}: ${m} sets ${pc[m]?.direct ?? 0} vs ${bc[m]?.direct}`); }
    }
    for (const s of p.slots) if (slotSeconds(s, catalog) / 60 > mins) { note('over time'); if (process.env.SHOW === 'time' && examples.length < 40) examples.push(`${tag}: ${s.title} ${Math.round(slotSeconds(s, catalog) / 60)} min`); }
    const v = validateProgram(p, { catalog, gymCtx: venue === 'gym' ? ctx : null, homeCtx: venue === 'home' ? ctx : null, sessionMinutes: mins });
    if (!v.ok) for (const i of v.issues) { note(`invalid ${i.code}`); if (process.env.SHOW === i.code && examples.length < 40) examples.push(`${tag}: ${i.message ?? ''}`); }
  }
}
console.log(`${runs} plans checked`);
console.log(Object.keys(fails).length ? fails : 'no failures');
for (const e of examples) console.log(' ', e);
