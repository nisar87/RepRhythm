/**
 * Staging check: for disposable accounts, recount the weekly sets from the
 * stored plan's prescriptions and compare them with "Why this plan?" and Today.
 * Env: BASE, OWN (owner number, used only to create "E2E fix test" accounts),
 *      APPROVED (approved ids file), EQUIP (json {items}).
 */
import { readFileSync } from 'node:fs';
import { Exercise, type ProgramBody, type Target } from '@reprhythm/contracts';
import { PRIORITY_AREAS, catalogView, muscleContribution, type PriorityArea } from '../src/index.js';

const B = process.env.BASE + '/v1';
const call = async (m: string, p: string, body?: unknown, t?: string) => {
  const r = await fetch(B + p, { method: m, headers: { 'content-type': 'application/json', ...(t ? { authorization: `Bearer ${t}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${m} ${p}: ${r.status} ${JSON.stringify(j)}`);
  return j as any;
};
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../../../content/catalog/starter/${f}.json`, import.meta.url), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const APPROVED = new Set(readFileSync(process.env.APPROVED!, 'utf8').split('\n').filter(Boolean));
const catalog = catalogView([...load('gym'), ...load('home-bands')]);
const kit = (JSON.parse(readFileSync(process.env.EQUIP!, 'utf8')) as { items: string[] }).items;
let pass = 0, fail = 0;
const check = (n: string, c: boolean, info?: unknown) => { if (c) { pass++; console.log('PASS', n); } else { fail++; console.log('FAIL', n, info === undefined ? '' : JSON.stringify(info)); } };
const owner = (await call('POST', '/auth/enter', { number: process.env.OWN })).token;
const wd = (new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Karachi' })).getDay() + 6) % 7;

function recount(body: ProgramBody) {
  const muscle: Record<string, number> = {}, area: Record<string, number> = {};
  for (const s of body.slots) for (const it of s.items) {
    if (it.role === 'conditioning' || it.role === 'warmup') continue;
    const c = muscleContribution(catalog.get(it.gymExerciseId!)!);
    for (const [t, w] of Object.entries(c)) if (w === 1) muscle[t] = (muscle[t] ?? 0) + it.sets;
    for (const a of Object.keys(PRIORITY_AREAS) as PriorityArea[]) if (PRIORITY_AREAS[a].targets.some((t) => c[t] === 1)) area[a] = (area[a] ?? 0) + it.sets;
  }
  return { muscle, area };
}

async function run(tag: string, weekdays: number[], mins: number) {
  const n = (await call('POST', '/admin/accounts', { label: 'E2E fix test' }, owner)).number;
  const t = (await call('POST', '/auth/enter', { number: n })).token;
  await call('POST', '/me/name', { preferredName: 'Test' }, t);
  const focus: Target[] = ['chest', 'side_delts', 'biceps', 'lats'];
  await call('PUT', '/me/profile', {
    expectedRevision: 0,
    profile: { ageYears: 39, goals: ['muscle_gain'], primaryGoal: 'muscle_gain', focusAreas: focus, startingPoint: null, experience: 'experienced', yearsTrained: 7, weekdays, sessionMinutes: mins, defaultSetting: 'gym', timeZone: 'Asia/Karachi', units: 'metric', baselineActivity: null, heightCm: null, weightKg: null, equationSex: null },
    equipment: [{ setting: 'gym', items: kit, bandLevels: { mini: [], long: [] } }],
    restrictions: [{ code: 'high_blood_pressure', duration: 'ongoing', note: null, clinicianProvided: false }],
  }, t);
  const today = await call('GET', '/me/today', undefined, t);
  const why = await call('GET', '/me/plan/why', undefined, t);
  const prog = (await call('GET', '/me/program', undefined, t)).program;
  console.log(`\n## ${tag}: plan ${prog.id} revision ${prog.revision}, template ${prog.templateId ?? prog.template_id ?? '?'}`);
  check(`${tag}: Today, Why and the stored plan are one plan`, today.workout?.programId === why.program.id && prog.id === why.program.id, { today: today.workout?.programId, why: why.program.id, prog: prog.id });
  const rc = recount(prog.body);
  for (const a of ['chest', 'shoulders', 'arms']) {
    const row = why.coverage.find((c: any) => c.key === a);
    check(`${tag}: ${row.label} chart ${row.sets} = sets in the prescriptions (${rc.area[a] ?? 0})`, row.sets === (rc.area[a] ?? 0));
    const line = why.lines.find((l: any) => l.title === `Priority: ${row.label}`)?.detail ?? '';
    check(`${tag}: ${row.label} line quotes ${row.sets}`, line.includes(`${row.sets} sets a week`), line);
    for (const p of row.parts ?? []) {
      check(`${tag}:   ${p.label} ${p.sets} (balanced ${p.balanced}) = prescriptions ${rc.muscle[p.key] ?? 0}`, p.sets === (rc.muscle[p.key] ?? 0) && line.toLowerCase().includes(`${p.label.toLowerCase()} ${p.sets}`), line);
    }
    if (row.parts) check(`${tag}: ${row.label} parts add up to ${row.sets}`, row.parts.reduce((s: number, p: any) => s + p.sets, 0) === row.sets);
    console.log(`   ${row.label}: ${row.sets} vs ${row.balanced}${row.parts ? ' — ' + row.parts.map((p: any) => `${p.label} ${p.sets} vs ${p.balanced}`).join(', ') : ''}; helper ${row.helper}`);
    console.log(`   "${line}"`);
  }
  for (const row of why.coverage.filter((c: any) => !c.priority)) check(`${tag}: ${row.label} ${row.sets} ≥ balanced ${row.balanced} and = prescriptions`, row.sets >= row.balanced && row.sets === (rc.muscle[row.key] ?? 0), row);
  const ids = prog.body.slots.flatMap((s: any) => s.items.map((i: any) => i.gymExerciseId));
  check(`${tag}: all ${new Set(ids).size} plan exercises approved`, ids.every((i: string) => APPROVED.has(i)), ids.filter((i: string) => !APPROVED.has(i)));
  check(`${tag}: every session within ${mins} min`, why.sessions.every((s: any) => s.minutes <= mins), why.sessions.map((s: any) => s.minutes));
  const w = today.workout;
  if (w) {
    const slot = prog.body.slots[w.slotIndex % prog.body.slots.length];
    check(`${tag}: Today's exercises and sets match the plan's ${slot.title}`, w.title === slot.title && JSON.stringify(w.items.map((i: any) => [i.exerciseId, i.sets ?? i.prescribedSets ?? i.targetSets])) === JSON.stringify(slot.items.map((i: any) => [i.gymExerciseId, i.sets])), { today: w.items.map((i: any) => [i.exerciseId, i.sets ?? i.prescribedSets]), plan: slot.items.map((i: any) => [i.gymExerciseId, i.sets]) });
  }
  for (const s of prog.body.slots) console.log(`   ${s.title}: ${s.items.map((i: any) => `${i.gymExerciseId}×${i.sets}`).join(', ')}`);
  return n;
}
const nums = [
  await run('six-day copy of owner profile, 60 min', [0, 1, 2, 3, 5, 6], 60),
  await run('4 days, 45 min', [...new Set([wd, 0, 1, 3, 4])].slice(0, 4).sort(), 45),
  await run('3 days, 60 min', [...new Set([wd, 0, 2, 4])].slice(0, 3).sort(), 60),
];
console.log(`\n${pass} passed, ${fail} failed`);
console.log('ACCOUNTS', JSON.stringify(nums.length));
