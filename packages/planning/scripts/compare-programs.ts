/**
 * Compare a Claude-designed week with the reviewed template for the same
 * profile: sessions, exercises, weekly sets per muscle, prescription style and
 * the rationale Claude gave (with the guidance it cited). Markdown to stdout.
 *
 * DIR=<dir with template.json and claude.json> VENUE=gym|home FOCUS=chest,side_delts \
 *   [APPROVED=<comma-separated review batch files>] tsx scripts/compare-programs.ts
 */
import { readFileSync } from 'node:fs';
import { Exercise, ProgramBody, type Target } from '@reprhythm/contracts';
import { MAJOR_MUSCLES, TRAINING_GUIDANCE, catalogView, muscleContribution, slotSeconds, weeklyCoverage } from '../src/index.js';

const root = new URL('../../../', import.meta.url);
const load = (f: string) => (JSON.parse(readFileSync(new URL(`content/catalog/starter/${f}.json`, root), 'utf8')) as unknown[]).map((x) => Exercise.parse(x));
const BATCH = new Set((process.env.APPROVED ?? 'content/catalog/reviews/starter-batch-1.mjs,content/catalog/reviews/starter-batch-2.mjs,content/catalog/reviews/starter-batch-3.mjs,content/catalog/reviews/starter-batch-4.mjs').split(',').flatMap((f) => {
  const src = readFileSync(new URL(f, root), 'utf8');
  return ['BATCH', 'REVISED'].flatMap((k) => { const part = src.split(`export const ${k} = [`)[1]; return part ? [...part.split('];')[0]!.matchAll(/'([a-z0-9_]+)'/g)].map((m) => m[1]!) : []; });
}));
const catalog = catalogView([...load('gym'), ...load('home-bands')].filter((e) => BATCH.has(e.id)).map((e) => ({ ...e, review: { ...e.review, status: 'approved' as const } })));
const dir = process.env.DIR!;
const venue = (process.env.VENUE ?? 'gym') as 'gym' | 'home';
const focus = (process.env.FOCUS ?? '').split(',').filter(Boolean) as Target[];
const tpl = ProgramBody.parse(JSON.parse(readFileSync(`${dir}/template.json`, 'utf8')));
const cl = JSON.parse(readFileSync(`${dir}/claude.json`, 'utf8'));
const ai = ProgramBody.parse(cl);
const idOf = (i: { gymExerciseId: string | null; homeExerciseId: string | null }) => (venue === 'gym' ? i.gymExerciseId : i.homeExerciseId) ?? i.gymExerciseId ?? i.homeExerciseId;
const name = (id: string | null) => (id ? catalog.get(id)?.name ?? `${id} (not approved)` : '—');
const lifts = (b: ProgramBody) => b.slots.flatMap((s) => s.items.filter((i) => i.role !== 'warmup' && i.role !== 'conditioning'));
const out: string[] = [];
const p = (s = '') => out.push(s);

p(`### Sessions`);
p(`| | Template | Claude |`);
p(`|---|---|---|`);
p(`| Block | ${tpl.blockWeeks} weeks, lighter week ${tpl.lighterWeek ?? 'none'} | ${ai.blockWeeks} weeks, lighter week ${ai.lighterWeek ?? 'none'} |`);
const n = Math.max(tpl.slots.length, ai.slots.length);
for (let k = 0; k < n; k++) {
  const cell = (b: ProgramBody) => {
    const s = b.slots[k];
    if (!s) return '—';
    const sets = s.items.reduce((a, i) => a + i.sets, 0);
    return `**${s.title}** · ${Math.round(slotSeconds(s, catalog) / 60)} min · ${sets} sets<br>${s.items.filter((i) => i.role !== 'warmup').map((i) => `${name(idOf(i))} ${i.sets}×${i.repsMin ?? ''}${i.repsMax && i.repsMax !== i.repsMin ? `–${i.repsMax}` : ''}${i.durationSeconds ? `${i.durationSeconds}s` : ''}`).join('<br>')}`;
  };
  p(`| Day ${k + 1} | ${cell(tpl)} | ${cell(ai)} |`);
}

const tc = weeklyCoverage(tpl, catalog, venue);
const ac = weeklyCoverage(ai, catalog, venue);
p();
p(`### Weekly sets per muscle (direct, sessions; +indirect at half)`);
p(`| Muscle | Template | Claude | Change |`);
p(`|---|---|---|---|`);
for (const m of [...MAJOR_MUSCLES, 'front_delts', 'rear_delts', 'biceps', 'triceps', 'area:chest', 'area:shoulders', 'area:arms', 'area:back']) {
  const t = tc[m];
  const a = ac[m];
  const f = (d?: { direct: number; indirect: number; sessions: number }) => (d ? `${d.direct} × ${d.sessions} (+${Math.round(d.indirect)})` : '0');
  const diff = (a?.direct ?? 0) - (t?.direct ?? 0);
  p(`| ${m}${focus.includes(m as Target) ? ' ★' : ''} | ${f(t)} | ${f(a)} | ${diff === 0 ? '=' : diff > 0 ? `+${diff}` : diff} |`);
}

const style = (b: ProgramBody) => {
  const L = lifts(b);
  const main = L.filter((i) => i.role === 'anchor' || i.role === 'primary');
  const acc = L.filter((i) => i.role !== 'anchor' && i.role !== 'primary');
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, x) => a + x, 0) / xs.length) * 10) / 10 : 0);
  const reps = (xs: typeof L) => `${avg(xs.map((i) => i.repsMin ?? 0))}–${avg(xs.map((i) => i.repsMax ?? 0))}`;
  return {
    sets: L.reduce((a, i) => a + i.sets, 0),
    exercises: new Set(L.map(idOf)).size,
    main: `${main.length} items, reps ${reps(main)}, rest ${avg(main.map((i) => i.restSeconds))} s, RIR ${avg(main.map((i) => i.rirTarget ?? 0))}`,
    acc: `${acc.length} items, reps ${reps(acc)}, rest ${avg(acc.map((i) => i.restSeconds))} s, RIR ${avg(acc.map((i) => i.rirTarget ?? 0))}`,
    progression: [...new Set(L.map((i) => i.progressionRuleId))].join(', '),
  };
};
const ts = style(tpl);
const as = style(ai);
p();
p(`### Prescription style`);
p(`| | Template | Claude |`);
p(`|---|---|---|`);
p(`| Weekly working sets | ${ts.sets} | ${as.sets} |`);
p(`| Different exercises | ${ts.exercises} | ${as.exercises} |`);
p(`| Anchor + primary lifts | ${ts.main} | ${as.main} |`);
p(`| Accessories | ${ts.acc} | ${as.acc} |`);
p(`| Progression rules | ${ts.progression} | ${as.progression} |`);

const ids = (b: ProgramBody) => new Set(lifts(b).map(idOf).filter((x): x is string => !!x));
const ti = ids(tpl);
const ai2 = ids(ai);
p();
p(`### Exercises`);
p(`- Added by Claude: ${[...ai2].filter((x) => !ti.has(x)).map(name).join(', ') || 'none'}`);
p(`- Dropped from template: ${[...ti].filter((x) => !ai2.has(x)).map(name).join(', ') || 'none'}`);
p(`- Kept: ${[...ai2].filter((x) => ti.has(x)).length}`);
const notPrime = lifts(ai).filter((i) => {
  const e = catalog.get(idOf(i) ?? '');
  return e && !Object.entries(muscleContribution(e)).some(([, w]) => w === 1);
});
if (notPrime.length) p(`- Note: ${notPrime.length} items have no full-weight muscle`);

p();
p(`### Claude's rationale (guidance ${cl.guidanceVersion ?? '?'}, ${cl.model ?? '?'}, ${cl.promptVersion ?? '?'})`);
p(`> ${ai.summary}`);
for (const r of ai.rationale ?? []) {
  p(`- **${r.change}** — ${r.why}`);
  p(`  - Evidence: ${r.evidence.map((id) => `${id} (${TRAINING_GUIDANCE.find((g) => g.id === id)?.source ?? 'unknown'})`).join('; ')}`);
}
console.log(out.join('\n'));
