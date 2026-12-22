/**
 * Reviewed plan library (D-42). Builds the same brief the live plan designer gets for a
 * covering set of scenarios, checks answers with the same gate as a live answer, and
 * bundles the plans that pass, so the app can use one without calling the API.
 *
 *   tsx scripts/plan-library.ts prep <dir>            write <dir>/<id>.brief.json for every scenario
 *   tsx scripts/plan-library.ts check <answer.json>   run the gate on one answer (prints problems; exit 1 if any)
 *   tsx scripts/plan-library.ts build <dir>           bundle every passing <id>.answer.json into the library
 *
 * No person's data is involved: scenarios are generic combinations of setup choices.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Exercise, FULL_GYM_PRESET, HOME_BANDS_PRESET, type Experience, type Goal, type Restriction, type RestrictionCode, type Target } from '@reprhythm/contracts';
import { MAJOR_MUSCLES, PRIORITY_AREAS, catalogView, composeFromTemplate, priorityAreas, weeklyCoverage, type PlanningContext } from '@reprhythm/planning';
import type { ProgramBody } from '@reprhythm/contracts';
import { composeRequest } from '../src/claude.js';
import { cardioFor, planGate, type GateProfile } from '../src/service.js';
import { librarySignature, type LibraryScenario } from '../src/library.js';

const RELEASE_FILE = new URL('../../../content/releases/catalog-r352.json', import.meta.url);
const OUT_JSON = new URL('../../../content/plan-library/library.json', import.meta.url);
const OUT_TS = new URL('../src/library.generated.ts', import.meta.url);

const release = JSON.parse(readFileSync(RELEASE_FILE, 'utf8')) as { release: string; records: unknown[] };
const catalog = catalogView(release.records.map((r) => Exercise.parse(r)).filter((e) => e.review.status === 'approved'));

export const KITS: Record<string, { setting: 'gym' | 'home'; items: string[] }> = {
  full_gym: { setting: 'gym', items: FULL_GYM_PRESET },
  limited_gym: { setting: 'gym', items: ['bodyweight', 'floor_mat', 'wall', 'flat_bench', 'adjustable_bench', 'dumbbell', 'cable_station', 'lat_pulldown', 'pullup_bar', 'treadmill', 'stationary_bike'] },
  home_bodyweight: { setting: 'home', items: ['bodyweight', 'floor_mat', 'wall', 'chair'] },
  home_mini_bands: { setting: 'home', items: HOME_BANDS_PRESET },
  home_bands_door: { setting: 'home', items: ['bodyweight', 'floor_mat', 'wall', 'chair', 'mini_loop_band', 'long_loop_band', 'door_anchor'] },
  home_dumbbells_chair: { setting: 'home', items: ['bodyweight', 'floor_mat', 'wall', 'chair', 'dumbbell'] },
  home_dumbbells_bench: { setting: 'home', items: ['bodyweight', 'floor_mat', 'wall', 'dumbbell', 'flat_bench', 'adjustable_bench', 'pullup_bar'] },
};
const GOALS: Goal[] = ['muscle_gain', 'strength', 'fat_loss', 'maintenance'];
const EXPERIENCE: Experience[] = ['beginner', 'returning', 'intermediate', 'experienced'];
const DAYS = [2, 3, 4, 5, 6];
const MINUTES = [30, 45, 60, 75, 90];
const KIT_IDS = Object.keys(KITS);
const LIMITS: RestrictionCode[][] = [[], [], ['avoid_heavy_straining'], ['high_blood_pressure'], ['no_floor_work'], ['no_jumping'], ['blood_sugar']];
const FOCUS: Target[][] = [[], [], [], ['chest'], ['lats', 'upper_back'], ['side_delts'], ['biceps', 'triceps'], ['glutes'], ['quads', 'hamstrings'], ['chest', 'side_delts'], ['glutes', 'hamstrings']];

/** Every goal × experience × days, with time, kit, limits and focus rotated so pairs are covered; then kit × limit pairs. */
export function scenarios(): LibraryScenario[] {
  const out: LibraryScenario[] = [];
  let n = 0;
  for (const goal of GOALS) for (const experience of EXPERIENCE) for (const days of DAYS) {
    const i = n++;
    out.push({ goal, goals: [], experience, days, minutes: MINUTES[(i * 3 + Math.floor(i / 5)) % MINUTES.length]!, kit: KIT_IDS[(i * 5 + Math.floor(i / 7)) % KIT_IDS.length]!, limits: LIMITS[(i * 3 + 1) % LIMITS.length]!, focus: goal === 'muscle_gain' || goal === 'maintenance' ? FOCUS[(i * 7) % FOCUS.length]! : (i % 4 === 0 ? FOCUS[(i * 7) % FOCUS.length]! : []), startingPoint: goal === 'fat_loss' && i % 2 === 0 ? 'extra_weight' : null });
  }
  for (const kit of KIT_IDS) for (const limits of LIMITS.slice(2)) {
    const i = n++;
    out.push({ goal: GOALS[i % 4]!, goals: [], experience: EXPERIENCE[(i >> 2) % 4]!, days: DAYS[i % 5]!, minutes: MINUTES[(i * 2) % 5]!, kit, limits, focus: i % 3 === 0 ? FOCUS[i % FOCUS.length]! : [], startingPoint: null });
  }
  // Fat loss with a priority area also builds muscle (as the app's setup does).
  for (const s of out) s.goals = s.goal === 'fat_loss' && s.focus.length ? ['fat_loss', 'muscle_gain'] : [s.goal];
  // Drop exact repeats (same signature), keep the first.
  const seen = new Set<string>();
  return out.filter((s) => { const k = idOf(s); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Stable id for a scenario's work files (the first key format; kept so answers stay matched). */
const idOf = (s: LibraryScenario) => createHash('sha256')
  .update(`${[s.goal, s.experience, `d${s.days}`, `m${s.minutes}`, [...s.limits].sort().join('+') || 'none', [...s.focus].sort().join('+') || 'balanced', s.startingPoint === 'extra_weight' ? 'low_impact' : 'any_impact'].join('|')}|${s.kit}`)
  .digest('hex').slice(0, 10);

function contextsFor(s: LibraryScenario) {
  const kit = KITS[s.kit]!;
  const restrictions: Restriction[] = s.limits.map((code) => ({ id: `lib-${code}`, code, status: 'active', duration: 'ongoing', note: null, clinicianProvided: false, exerciseId: null, similarityGroup: null, startedOn: '2026-01-01', resolvedOn: null }));
  const ctx: PlanningContext = { setting: kit.setting, inventory: new Set(['bodyweight', ...kit.items]), restrictions, hidden: [] };
  return { gymCtx: kit.setting === 'gym' ? ctx : null, homeCtx: kit.setting === 'home' ? ctx : null };
}

function profileFor(s: LibraryScenario): GateProfile {
  const goals = s.goals;
  return { weekdays: Array.from({ length: s.days }, (_, i) => i), experience: s.experience, primaryGoal: s.goal, goals, focusAreas: s.focus, sessionMinutes: s.minutes, defaultSetting: KITS[s.kit]!.setting, startingPoint: s.startingPoint } as unknown as GateProfile;
}

function brief(s: LibraryScenario) {
  const { gymCtx, homeCtx } = contextsFor(s);
  const p = profileFor(s);
  const gate = planGate({ catalog, gymCtx, homeCtx, profile: p });
  const template = composeFromTemplate({ daysPerWeek: s.days, experience: s.experience, primaryGoal: s.goal, goals: p.goals, focusAreas: s.focus, gymCtx, homeCtx, catalog, sessionMinutes: s.minutes, startingPoint: s.startingPoint as never });
  const req = composeRequest({
    goals: p.goals, primaryGoal: s.goal, focusAreas: s.focus, experience: s.experience, yearsTrained: null, daysPerWeek: s.days, sessionMinutes: s.minutes,
    defaultSetting: KITS[s.kit]!.setting, restrictionCodes: s.limits, cardio: cardioFor(p as never), reasonCode: 'initial_block', trainingSummary: null,
    templateSuggestion: template, gymCtx, homeCtx, catalog, doseTargets: gate.doseTargets,
  });
  return { gate, req };
}

function check(id: string, raw: unknown) {
  const s = scenarios().find((x) => idOf(x) === id);
  if (!s) return { scenario: null, body: null, problems: [`unknown scenario ${id}`] };
  const { gate, req } = brief(s);
  const r = gate.examine(raw, req.allowlist);
  if (!r.body) return { scenario: s, body: null, problems: r.problems };
  const floor = maintenanceProblems(r.body as ProgramBody, gate.balanced, gate.venue, s.focus, s.days);
  return { scenario: s, body: floor.length ? null : r.body, problems: floor };
}

/**
 * Library plans are served with no further review, so they also keep every muscle that is not
 * a priority at a maintaining dose: at least two-thirds of its balanced-week direct sets
 * (about a third maintains muscle, Bickel 2011; two-thirds is the app's own floor, D-41).
 */
function maintenanceProblems(body: ProgramBody, balanced: ProgramBody, venue: 'gym' | 'home', focus: Target[], days: number): string[] {
  const pc = weeklyCoverage(body, catalog, venue, days);
  const bc = weeklyCoverage(balanced, catalog, venue, days);
  const prio = new Set(priorityAreas(focus).flatMap((a) => PRIORITY_AREAS[a].targets));
  return MAJOR_MUSCLES.filter((m) => !prio.has(m)).flatMap((m) => {
    const need = Math.ceil(((bc[m]?.direct ?? 0) * 2) / 3);
    const has = pc[m]?.direct ?? 0;
    return has < need ? [`${m} has ${has} direct weekly sets; keep at least ${need} (two-thirds of the balanced week's ${bc[m]?.direct ?? 0}) so it is maintained.`] : [];
  });
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'prep') {
  mkdirSync(arg!, { recursive: true });
  const list = scenarios();
  for (const s of list) {
    const { req } = brief(s);
    writeFileSync(`${arg}/${idOf(s)}.brief.json`, JSON.stringify({ id: idOf(s), scenario: s, system: req.system, request: req.request }, null, 1));
  }
  writeFileSync(`${arg}/index.json`, JSON.stringify(list.map((s) => ({ id: idOf(s), ...s })), null, 1));
  console.log(`${list.length} briefs written to ${arg}`);
} else if (cmd === 'rules') {
  // How the app's own rule-built plan fares against the same gate, per scenario.
  let pass = 0;
  for (const s of scenarios()) {
    const { gate, req } = brief(s);
    const r = gate.examine((req.request as { reviewedTemplate: unknown }).reviewedTemplate, req.allowlist);
    if (r.problems.length) console.log(`FAIL ${idOf(s)} ${s.goal} ${s.experience} ${s.days}d ${s.minutes}m ${s.kit} [${s.limits.join(',')}] [${s.focus.join(',')}]\n  - ${r.problems.slice(0, 3).join('\n  - ')}`);
    else pass++;
  }
  console.log(`${pass} of ${scenarios().length} rule plans pass the gate`);
} else if (cmd === 'check') {
  const raw = JSON.parse(readFileSync(arg!, 'utf8')) as { id: string; plan: unknown };
  const r = check(raw.id, raw.plan);
  if (r.problems.length) { console.log(`FAIL ${raw.id}\n- ${r.problems.join('\n- ')}`); process.exit(1); }
  console.log(`PASS ${raw.id}`);
} else if (cmd === 'checkall') {
  let pass = 0;
  const files = readdirSync(arg!).filter((x) => x.endsWith('.answer.json')).sort();
  for (const f of files) {
    const raw = JSON.parse(readFileSync(`${arg}/${f}`, 'utf8')) as { id: string; plan: unknown };
    const r = check(raw.id, raw.plan);
    if (r.problems.length) console.log(`FAIL ${raw.id}\n  - ${r.problems.join('\n  - ')}`);
    else pass++;
  }
  console.log(`${pass} of ${files.length} answers pass`);
} else if (cmd === 'build') {
  const entries: { signature: string; setting: 'gym' | 'home'; kit: string[]; scenario: LibraryScenario; body: unknown }[] = [];
  const failed: string[] = [];
  for (const f of readdirSync(arg!).filter((x) => x.endsWith('.answer.json')).sort()) {
    const raw = JSON.parse(readFileSync(`${arg}/${f}`, 'utf8')) as { id: string; plan: unknown };
    const r = check(raw.id, raw.plan);
    if (r.body && r.scenario) entries.push({ signature: librarySignature(r.scenario), setting: KITS[r.scenario.kit]!.setting, kit: ['bodyweight', ...KITS[r.scenario.kit]!.items].filter((k, i, a) => a.indexOf(k) === i).sort(), scenario: r.scenario, body: r.body });
    else failed.push(`${raw.id}: ${r.problems.slice(0, 2).join('; ')}`);
  }
  if (!existsSync(new URL('.', OUT_JSON))) mkdirSync(new URL('.', OUT_JSON), { recursive: true });
  const lib = { release: release.release, count: entries.length, entries };
  writeFileSync(OUT_JSON, JSON.stringify(lib, null, 1) + '\n');
  writeFileSync(OUT_TS, `// Generated by scripts/plan-library.ts build. Do not edit.\nexport const LIBRARY_RELEASE = ${JSON.stringify(release.release)};\nexport const LIBRARY: readonly { signature: string; setting: 'gym' | 'home'; kit: readonly string[]; body: unknown }[] = ${JSON.stringify(entries.map((e) => ({ signature: e.signature, setting: e.setting, kit: e.kit, body: e.body })))};\n`);
  console.log(`${entries.length} plans bundled; ${failed.length} failed${failed.length ? `:\n- ${failed.join('\n- ')}` : ''}`);
} else {
  console.log('usage: plan-library.ts prep|check|build <path>');
  process.exit(2);
}
